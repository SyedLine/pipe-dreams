"""US propane stocks: 5-year band, end-of-March projection (Base / Tight / Loose) and back-test.

Season = April to March, indexed by week (week 0 = first EIA week ending on or after 1 April),
so the winter draw is one continuous line across the new year.

Projection, each future week until 31 March (the balance identity):
    stocks(t+1) = stocks(t) + 7 * (production + imports - exports - product_supplied)
Each future weekly flow = its 5-year average for that season week + today's deviation from
normal (last 4 weeks vs the 5-year average for the same 4 weeks), fading by `anomaly_decay`
per week (0.8 = about a 3-week half-life).

Why not the spec's first method (last 4-week average x seasonal ratio)? Back-tested over 5
winters x 4 start dates it missed end-of-March stocks by 12.1 MMbbl on average; this method
misses by ~7.4, about the same as a naive "5-year average draw" benchmark, while keeping the
flow structure that the Tight / Loose scenarios need. Both comparisons are published.

Tight / Loose are WEATHER scenarios. Demand sensitivity comes from a regression of weekly product
supplied on NOAA heating degree days for propane-heating households (Oct to Mar, last 5 winters,
2-week smoothing, linear trend). Tight = the coldest rest-of-winter on record since 2018/19 relative
to normal, Loose = the mildest; the difference in degree days times the sensitivity is added to
product supplied each week. Exports stay at base (Gulf docks run near capacity).
The weekly EIA balance closes to within a few kb per week (product supplied is derived), so the
identity is safe to iterate.
"""
from __future__ import annotations

import json
from datetime import date, timedelta

import pandas as pd

from common import CONTENT, now_iso, read_json, write_json

import numpy as np

WEATHER_WEEKS = (26, 51)  # about 1 Oct to end of March

FLOWS = ["production", "imports", "exports", "product_supplied"]


def season_of(d: pd.Timestamp) -> int:
    return d.year if d.month >= 4 else d.year - 1


def season_start(season: int) -> pd.Timestamp:
    """First Friday (EIA week-ending day) on or after 1 April."""
    d = pd.Timestamp(date(season, 4, 1))
    return d + timedelta(days=(4 - d.weekday()) % 7)


def end_of_march(season: int) -> pd.Timestamp:
    """Last Friday on or before 31 March of the following year."""
    d = pd.Timestamp(date(season + 1, 3, 31))
    return d - timedelta(days=(d.weekday() - 4) % 7)


def load_frame() -> pd.DataFrame:
    src = read_json("propane_weekly.json")
    if not src:
        raise RuntimeError("propane_weekly.json missing: run eia_propane.py first")
    df = pd.DataFrame({k: pd.Series({x["period"]: x["value"] for x in v["data"]}) for k, v in src["series"].items()})
    df.index = pd.to_datetime(df.index)
    df = df.sort_index()
    df["season"] = [season_of(d) for d in df.index]
    df["week"] = [(d - season_start(s)).days // 7 for d, s in zip(df.index, df["season"])]
    return df


def project(df: pd.DataFrame, t0: pd.Timestamp, pct: dict[str, float] | None = None, decay: float = 0.8,
            method: str = "anomaly", ps_add: dict[int, float] | None = None) -> pd.Series:
    """Project stocks from week t0 (inclusive, actual) to end of March, using only data up to t0.
    method: "anomaly" (published), "ratio" (spec's first method) or "naive" (5-yr average draw)."""
    pct = pct or {}
    hist = df[df.index <= t0]
    season = season_of(t0)
    prior = hist[(hist.season >= season - 5) & (hist.season < season)]
    w0 = int(hist.loc[t0, "week"])
    window = [w0 - 3, w0 - 2, w0 - 1, w0]
    last4 = hist[FLOWS].tail(4).mean()
    base_window = prior[prior.week.isin(window)][FLOWS].mean()
    by_week = prior.groupby("week")[FLOWS].mean()
    avg_stocks = prior.groupby("week")["stocks"].mean()
    anomaly = last4 - base_window

    stocks0 = stocks = float(hist.loc[t0, "stocks"])
    out = {t0: stocks}
    t, w, k = t0, w0, 0
    stop = end_of_march(season)
    while t < stop:
        t, w, k = t + timedelta(days=7), w + 1, k + 1
        seasonal = by_week.loc[w] if w in by_week.index else by_week.iloc[-1]
        if method == "naive":
            ws = w if w in avg_stocks.index else avg_stocks.index[-1]
            out[t] = stocks0 + float(avg_stocks.loc[ws] - avg_stocks.loc[w0])
            continue
        f = last4 * (seasonal / base_window) if method == "ratio" else seasonal + anomaly * decay**k
        f = f.copy()
        for key, p in pct.items():
            f[key] *= 1 + p
        if ps_add and w in ps_add:
            f["product_supplied"] += ps_add[w]
        stocks += 7 * (f.production + f.imports - f.exports - f.product_supplied)
        out[t] = stocks
    return pd.Series(out)


def backtest(df: pd.DataFrame, season: int, weeks: list[int], decay: float, method: str) -> list[dict]:
    rows = []
    for s in range(season - 5, season):
        actual = df[(df.season == s) & (df.index == end_of_march(s))]
        for wk in weeks:
            r = df[(df.season == s) & (df.week == wk)]
            if r.empty or actual.empty:
                continue
            pred = float(project(df, r.index[0], decay=decay, method=method).iloc[-1])
            rows.append({"season": s, "week": wk, "start": r.index[0].strftime("%Y-%m-%d"),
                         "start_stocks_mmb": round(float(r.stocks.iloc[0]) / 1000, 2),
                         "projected_mmb": round(pred / 1000, 2), "actual_mmb": round(float(actual.stocks.iloc[0]) / 1000, 2),
                         "error_mmb": round((pred - float(actual.stocks.iloc[0])) / 1000, 2)})
    return rows


def band(df: pd.DataFrame, season: int) -> pd.DataFrame:
    prior = df[(df.season >= season - 5) & (df.season < season)]
    g = prior.groupby("week")["stocks"]
    return pd.DataFrame({"min": g.min(), "max": g.max(), "avg": g.mean(), "n": g.count()})


HDD: pd.DataFrame | None = None  # NOAA weekly HDD with its own (longer) season/week index


def add_hdd(df: pd.DataFrame) -> int:
    """Attach weekly HDD to the EIA frame; keep NOAA's longer history for normals. Returns first full season."""
    global HDD
    src = read_json("hdd.json")
    if not src:
        raise RuntimeError("hdd.json missing: run noaa_hdd.py first")
    s = pd.Series({pd.Timestamp(x["period"]): x["value"] for x in src["weekly"]}).sort_index()
    h = pd.DataFrame({"hdd": s})
    h["season"] = [season_of(d) for d in h.index]
    h["week"] = [(d - season_start(se)).days // 7 for d, se in zip(h.index, h["season"])]
    HDD = h
    df["hdd"] = s.reindex(df.index)
    return int(h.season.min()) + 1


def hdd_normal(df: pd.DataFrame, season: int, first: int) -> pd.Series:
    """Normal weekly HDD = average of up to 10 prior seasons in NOAA's record."""
    prior = HDD[(HDD.season >= max(first, season - 10)) & (HDD.season < season)]
    return prior.groupby("week").hdd.mean()


def fit_weather(df: pd.DataFrame, season: int) -> dict:
    """product_supplied (2-wk avg) = a + b * HDD (2-wk avg) + c * trend, Oct to Mar, last 5 winters."""
    d = df.assign(ps2=df.product_supplied.rolling(2).mean(), hdd2=df.hdd.rolling(2).mean())
    s = d[(d.week >= WEATHER_WEEKS[0]) & (d.week <= WEATHER_WEEKS[1]) & (d.season >= season - 5) & (d.season < season)].dropna(subset=["ps2", "hdd2"])
    X = np.c_[np.ones(len(s)), s.hdd2, s.season - (season - 5)]
    y = s.ps2.to_numpy()
    coef = np.linalg.lstsq(X, y, rcond=None)[0]
    pred = X @ coef
    r2 = 1 - ((y - pred) ** 2).sum() / ((y - y.mean()) ** 2).sum()
    return {"b_kbd_per_hdd": round(float(coef[1]), 2), "trend_kbd_per_year": round(float(coef[2]), 1), "r2": round(float(r2), 2), "n": int(len(s)),
            "seasons": f"{season - 5}/{str(season - 4)[2:]} to {season - 1}/{str(season)[2:]}"}


def build() -> dict:
    a = json.loads((CONTENT / "assumptions.json").read_text())["projection"]
    decay = float(a["anomaly_decay"])
    df = load_frame()
    first = add_hdd(df)
    t0 = df.index[-1]
    season = season_of(t0)
    b = band(df, season)
    cur = df[df.season == season]
    eom_week = (end_of_march(season) - season_start(season)).days // 7
    w_now = int(df.loc[t0, "week"])

    # Weather scenarios: rest-of-winter HDD ratio to normal in each past winter since `first`
    wx = fit_weather(df, season)
    B = wx["b_kbd_per_hdd"]
    normal = hdd_normal(df, season, first)
    ratios = {}
    # Rank the last 10 winters against one fixed normal (the same 10-year average used for Base)
    rest = range(w_now + 1, eom_week + 1)
    for ss in range(max(first, season - 10), season):
        act = HDD[(HDD.season == ss) & (HDD.week > w_now) & (HDD.week <= eom_week)].hdd
        if len(act) >= len(rest) - 1:
            ratios[ss] = float(act.sum() / normal.reindex(rest).sum())
    cold_s = max(ratios, key=ratios.get)
    mild_s = min(ratios, key=ratios.get)
    adds = {
        "base": None,
        "tight": {w: B * (ratios[cold_s] - 1) * float(normal.get(w, 0)) for w in range(w_now + 1, eom_week + 1)},
        "loose": {w: B * (ratios[mild_s] - 1) * float(normal.get(w, 0)) for w in range(w_now + 1, eom_week + 1)},
    }
    xpct = {"base": None, "tight": {"exports": a["tight"]["exports_pct"] / 100}, "loose": {"exports": a["loose"]["exports_pct"] / 100}}
    paths = {k: project(df, t0, xpct[k], decay, ps_add=v) for k, v in adds.items()}
    # Decomposition: weather alone and exports alone, end-of-March change vs Base (MMbbl)
    base_end = float(paths["base"].iloc[-1])
    parts = {}
    for k in ("tight", "loose"):
        w_only = float(project(df, t0, None, decay, ps_add=adds[k]).iloc[-1])
        x_only = float(project(df, t0, xpct[k], decay).iloc[-1])
        parts[k] = {"weather_mmb": round((w_only - base_end) / 1000, 1), "exports_mmb": round((x_only - base_end) / 1000, 1)}
    lbl = lambda ss: f"{ss}/{str(ss + 1)[2:]}"  # noqa: E731
    scen = {
        "base": {"label": "Normal weather (10-year average degree days)"},
        "tight": {"label": f"Coldest rest-of-winter of the last {len(ratios)} ({lbl(cold_s)}, {ratios[cold_s] - 1:+.0%} degree days) and exports {a['tight']['exports_pct']:+d}%",
                  "hdd_ratio": round(ratios[cold_s], 3), "exports_pct": a["tight"]["exports_pct"], **parts["tight"]},
        "loose": {"label": f"Mildest rest-of-winter of the last {len(ratios)} ({lbl(mild_s)}, {ratios[mild_s] - 1:+.0%} degree days) and exports {a['loose']['exports_pct']:+d}%",
                  "hdd_ratio": round(ratios[mild_s], 3), "exports_pct": a["loose"]["exports_pct"], **parts["loose"]},
    }
    # Season-to-date weather vs normal (from about 1 October)
    std = cur[(cur.week >= WEATHER_WEEKS[0])].dropna(subset=["hdd"])
    std_norm = float(normal.reindex(std.week).sum())
    weather = {
        **wx,
        "normal_seasons": f"{lbl(max(first, season - 10))} to {lbl(season - 1)}",
        "season_to_date": {"from": std.index[0].strftime("%Y-%m-%d") if len(std) else None, "to": std.index[-1].strftime("%Y-%m-%d") if len(std) else None,
                           "hdd": round(float(std.hdd.sum())), "normal": round(std_norm), "pct_vs_normal": round((float(std.hdd.sum()) / std_norm - 1) * 100, 1) if std_norm else None},
        "rest_of_winter_normal_hdd": round(float(normal.reindex(range(w_now + 1, eom_week + 1)).sum())),
        "weekly": [{"week": int(w), "date": d.strftime("%Y-%m-%d"), "hdd": float(h), "normal": round(float(normal.get(w, np.nan)), 1)}
                   for d, w, h in zip(std.index, std.week, std.hdd)],
        "normal_rest": [{"week": int(w), "normal": round(float(normal[w]), 1)} for w in range(w_now + 1, eom_week + 1) if w in normal.index],
        "winters": [{"season": lbl(ss), "ratio": round(r, 3)} for ss, r in sorted(ratios.items())],
    }
    eom_avg = float(b.loc[eom_week, "avg"]) if eom_week in b.index else None

    # Back-test 1: same start week in each of the last 3 completed winters (published table).
    w0 = int(df.loc[t0, "week"])
    recent = [x for x in backtest(df, season, [w0], decay, "anomaly") if x["season"] >= season - 3]
    for x in recent:
        x["season"] = f"{x['season']}/{str(x['season'] + 1)[2:]}"
    # Back-test 2: 5 winters x 4 start dates (early Nov, Dec, Jan, Feb), three methods compared.
    grid = [31, 35, 39, 43]
    compare = {}
    for m, label in [("anomaly", "Published method (seasonal flows + fading anomaly)"),
                     ("ratio", "Spec first draft (last 4 weeks x seasonal ratio)"),
                     ("naive", "Naive benchmark (5-year average draw)")]:
        e = [x["error_mmb"] for x in backtest(df, season, grid, decay, m)]
        compare[m] = {"label": label, "runs": len(e), "mae_mmb": round(sum(map(abs, e)) / len(e), 1), "bias_mmb": round(sum(e) / len(e), 1)}
    # Hindsight: the published method told the actual weather that followed (shows how much error weather explains)
    hs = []
    for x in backtest(df, season, grid, decay, "anomaly"):
        ss, wk0 = x["season"], x["week"]
        n = hdd_normal(df, ss, first)
        win = HDD[(HDD.season == ss) & (HDD.week > wk0) & (HDD.week <= (end_of_march(ss) - season_start(ss)).days // 7)]
        dh = float(np.nansum(win.hdd.to_numpy() - n.reindex(win.week).to_numpy()))
        hs.append(x["error_mmb"] - 7 * B * dh / 1000)
    compare["hindsight_weather"] = {"label": "Published method, told the actual weather afterwards", "runs": len(hs),
                                    "mae_mmb": round(sum(map(abs, hs)) / len(hs), 1), "bias_mmb": round(sum(hs) / len(hs), 1)}

    def wk(ts: pd.Timestamp) -> int:
        return (ts - season_start(season)).days // 7

    latest = float(cur.stocks.iloc[-1])
    avg_now = float(b.loc[w0, "avg"])
    return {
        "source": "Derived from EIA weekly propane/propylene data (see propane_weekly.json)",
        "source_url": "https://www.eia.gov/petroleum/supply/weekly/",
        "retrieved_at": now_iso(),
        "units": "million barrels",
        "as_of": t0.strftime("%Y-%m-%d"),
        "season": f"{season}/{str(season + 1)[2:]}",
        "season_start": season_start(season).strftime("%Y-%m-%d"),
        "band_seasons": f"{season - 5}/{str(season - 4)[2:]} to {season - 1}/{str(season)[2:]}",
        "latest_mmb": round(latest / 1000, 2),
        "vs_5yr_avg_mmb": round((latest - avg_now) / 1000, 2),
        "band": [
            {"week": int(w), "min": round(r["min"] / 1000, 2), "max": round(r["max"] / 1000, 2), "avg": round(r["avg"] / 1000, 2)}
            for w, r in b.iterrows()
        ],
        "current": [{"week": int(w), "date": d.strftime("%Y-%m-%d"), "value": round(v / 1000, 2)} for d, w, v in zip(cur.index, cur.week, cur.stocks)],
        "projection": {
            k: [{"week": wk(d), "date": d.strftime("%Y-%m-%d"), "value": round(v / 1000, 2)} for d, v in p.items()] for k, p in paths.items()
        },
        "scenarios": scen,
        "end_of_march": {
            "date": end_of_march(season).strftime("%Y-%m-%d"),
            "five_year_avg_mmb": round(eom_avg / 1000, 2) if eom_avg else None,
            **{k: round(float(p.iloc[-1]) / 1000, 2) for k, p in paths.items()},
        },
        "anomaly_decay": decay,
        "weather": weather,
        "backtest": recent,
        "backtest_mean_abs_error_mmb": round(sum(abs(x["error_mmb"]) for x in recent) / len(recent), 2) if recent else None,
        "method_comparison": compare,
    }


if __name__ == "__main__":
    d = build()
    write_json("propane_projection.json", d)
    e = d["end_of_march"]
    print(f"propane_projection.json: {d['latest_mmb']} MMbbl ({d['vs_5yr_avg_mmb']:+} vs 5-yr avg); "
          f"end-Mar base {e['base']} / tight {e['tight']} / loose {e['loose']} vs 5-yr avg {e['five_year_avg_mmb']}")
    for x in d["backtest"]:
        print("  backtest", x)
    for m, c in d["method_comparison"].items():
        print(f"  {m:8s} MAE {c['mae_mmb']} bias {c['bias_mmb']} over {c['runs']} runs")

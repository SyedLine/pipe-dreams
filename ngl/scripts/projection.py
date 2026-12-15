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

Tight / Loose scale exports and product supplied by the percentages in assumptions.json.
The weekly EIA balance closes to within a few kb per week (product supplied is derived), so the
identity is safe to iterate.
"""
from __future__ import annotations

import json
from datetime import date, timedelta

import pandas as pd

from common import CONTENT, now_iso, read_json, write_json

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
            method: str = "anomaly") -> pd.Series:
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


def build() -> dict:
    a = json.loads((CONTENT / "assumptions.json").read_text())["projection"]
    decay = float(a["anomaly_decay"])
    scen = {
        "base": {},
        "tight": {"exports": a["tight"]["exports_pct"] / 100, "product_supplied": a["tight"]["product_supplied_pct"] / 100},
        "loose": {"exports": a["loose"]["exports_pct"] / 100, "product_supplied": a["loose"]["product_supplied_pct"] / 100},
    }
    df = load_frame()
    t0 = df.index[-1]
    season = season_of(t0)
    b = band(df, season)
    cur = df[df.season == season]

    paths = {k: project(df, t0, p, decay) for k, p in scen.items()}
    eom_week = (end_of_march(season) - season_start(season)).days // 7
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

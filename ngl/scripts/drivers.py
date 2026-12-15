"""Drivers tab data: crop drying (PADD 2 through harvest), Middle East premium (Saudi CP over Mont Belvieu),
Canadian gas and propane production, plus hand-curated, sourced event facts (content/drivers_facts.json).
Weather lives in propane_projection.json (it also drives the scenarios)."""
from __future__ import annotations

import json

import pandas as pd

import projection as P
from arb import BBL_PER_T, GAL_PER_BBL
from common import CONTENT, now_iso, read_json, write_json


def crop_drying(df: pd.DataFrame) -> dict:
    season = P.season_of(df.index[-1])

    def harvest(ss: int):
        x = df[df.season == ss]
        sep, nov = x[x.index.month == 9], x[x.index.month == 11]
        if sep.empty or nov.empty:
            return None
        return {"season": f"{ss}/{str(ss + 1)[2:]}", "start": sep.index[0].strftime("%Y-%m-%d"), "end": nov.index[-1].strftime("%Y-%m-%d"),
                "change_mmb": round((nov.stocks_padd2.iloc[-1] - sep.stocks_padd2.iloc[0]) / 1000, 2)}

    rows = [h for ss in range(season - 5, season + 1) if (h := harvest(ss))]
    prior = [r["change_mmb"] for r in rows if r["season"] != f"{season}/{str(season + 1)[2:]}"]
    b = P.band(df.assign(stocks=df.stocks_padd2), season)
    cur = df[df.season == season]
    return {
        "harvest": rows,
        "prior_avg_change_mmb": round(sum(prior) / len(prior), 2) if prior else None,
        "band": [{"week": int(w), "min": round(r["min"] / 1000, 2), "max": round(r["max"] / 1000, 2), "avg": round(r["avg"] / 1000, 2)} for w, r in b.iterrows()],
        "current": [{"week": int(w), "date": d.strftime("%Y-%m-%d"), "value": round(v / 1000, 2)} for d, w, v in zip(cur.index, cur.week, cur.stocks_padd2)],
        "season_start": P.season_start(season).strftime("%Y-%m-%d"),
        "source": "U.S. EIA Weekly Petroleum Status Report, Midwest (PADD 2) propane/propylene stocks (WPRSTP21)",
    }


def mideast_premium() -> dict:
    arb = read_json("arb.json")
    rows = []
    for h in arb["history"]:
        if h.get("cp_usd_t") is None or h.get("belvieu_cpg") is None:
            rows.append({"month": h["month"], "premium_usd_t": None})
            continue
        belvieu_t = h["belvieu_cpg"] / 100 * GAL_PER_BBL * BBL_PER_T
        rows.append({"month": h["month"], "cp_usd_t": h["cp_usd_t"], "belvieu_usd_t": round(belvieu_t, 1), "premium_usd_t": round(h["cp_usd_t"] - belvieu_t, 1)})
    return {"monthly": rows, "source": "Saudi Aramco propane CP (public announcements) minus EIA Mont Belvieu monthly average converted at 12.4 bbl/t"}


def canada_gas() -> dict:
    g = read_json("canada_gas.json")
    gas = {x["month"]: x["bcfd"] for x in g["gas"]}
    prop = {x["month"]: x["canada_kbd"] for x in g["propane"]}
    last = g["gas"][-1]["month"]
    ly = f"{int(last[:4]) - 1}{last[4:]}"
    lastp = g["propane"][-1]["month"]
    lyp = f"{int(lastp[:4]) - 1}{lastp[4:]}"
    return {
        "gas_last": {"month": last, "bcfd": gas[last], "yoy_pct": round((gas[last] / gas[ly] - 1) * 100, 1) if ly in gas else None},
        "propane_last": {"month": lastp, "kbd": prop[lastp], "yoy_pct": round((prop[lastp] / prop[lyp] - 1) * 100, 1) if lyp in prop else None},
        "gas": g["gas"][-36:],
        "propane": g["propane"][-36:],
        "source": g["source"],
    }


def build() -> dict:
    df = P.load_frame()
    return {
        "source": "Derived from EIA, Saudi Aramco CP, Statistics Canada; facts hand-curated with sources",
        "source_url": "https://www.eia.gov/petroleum/supply/weekly/",
        "retrieved_at": now_iso(),
        "units": "see each block",
        "crop_drying": crop_drying(df),
        "mideast": mideast_premium(),
        "canada": canada_gas(),
        "facts": json.loads((CONTENT / "drivers_facts.json").read_text()),
    }


if __name__ == "__main__":
    d = build()
    write_json("drivers.json", d)
    cd = d["crop_drying"]
    print(f"drivers.json: PADD 2 harvest change {cd['harvest'][-1]} vs prior avg {cd['prior_avg_change_mmb']}; "
          f"gas {d['canada']['gas_last']}; propane {d['canada']['propane_last']}; ME premium last {d['mideast']['monthly'][-1]}")

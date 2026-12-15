"""Shared conversions and the Gulf vs West Coast propane export arb.

Route A, US Gulf Coast to Japan (netback at Mont Belvieu):
    netback_A = Asian price - US terminal fee - freight (USGC to Japan) - Panama toll - Panama slot premium
    spread_A  = netback_A - Mont Belvieu spot            (positive = arb open)
Route B, Canadian West Coast to Japan (netback at the Edmonton hub):
    netback_B = Asian price - freight (Prince Rupert to Japan) - Canadian terminal fee - rail (Edmonton to coast)
    domestic  = Conway - rail (Edmonton to Conway),  Conway = Mont Belvieu + Conway-vs-Belvieu diff
    spread_B  = netback_B - domestic
Asian price = Saudi Aramco propane CP (+ optional delivered premium), a public proxy for the FEI.
All results in US$/bbl, also shown in c/gal. The site's TypeScript calculator mirrors this file.
"""
from __future__ import annotations

import csv
import json

from common import CONTENT, now_iso, read_json, write_json

A = json.loads((CONTENT / "assumptions.json").read_text())
GAL_PER_BBL = A["conversions"]["gal_per_bbl"]          # 42
BBL_PER_T = A["conversions"]["bbl_per_tonne_propane"]  # 12.4


def cpg_to_bbl(cpg: float) -> float:
    return cpg * GAL_PER_BBL / 100  # c/gal x 0.42 = $/bbl


def bbl_to_cpg(usd_bbl: float) -> float:
    return usd_bbl * 100 / GAL_PER_BBL


def t_to_bbl(usd_t: float) -> float:
    return usd_t / BBL_PER_T


def defaults() -> dict:
    return {k: v["value"] for k, v in A["arb"].items()}


def arb(cp_usd_t: float, belvieu_cpg: float, p: dict) -> dict:
    asia = t_to_bbl(cp_usd_t + p["asian_premium_usd_t"])
    belvieu = cpg_to_bbl(belvieu_cpg)
    a_net = (asia - cpg_to_bbl(p["us_terminal_fee_cpg"]) - t_to_bbl(p["freight_usgc_japan_usd_t"])
             - t_to_bbl(p["panama_toll_usd_t"] + p["panama_auction_usd_t"]))
    b_net = (asia - t_to_bbl(p["freight_prince_rupert_japan_usd_t"]) - cpg_to_bbl(p["ca_terminal_fee_cpg"])
             - p["rail_edmonton_coast_usd_bbl"])
    conway = belvieu + cpg_to_bbl(p["conway_vs_belvieu_cpg"])
    domestic_b = conway - p["rail_edmonton_conway_usd_bbl"]
    r = {
        "asia_usd_bbl": asia, "belvieu_usd_bbl": belvieu,
        "a_netback": a_net, "a_spread": a_net - belvieu,
        "b_netback": b_net, "b_domestic": domestic_b, "b_spread": b_net - domestic_b,
    }
    r["winner"] = "west_coast" if r["b_spread"] > r["a_spread"] else "gulf"
    r["margin"] = abs(r["b_spread"] - r["a_spread"])
    return {k: (round(v, 3) if isinstance(v, float) else v) for k, v in r.items()}


def load_cp() -> list[dict]:
    with open(CONTENT / "saudi_cp.csv") as f:
        return [{"month": r["month"], "cp": float(r["propane_cp_usd_t"]) if r["propane_cp_usd_t"] else None,
                 "source_url": r["source_url"], "note": r["note"]} for r in csv.DictReader(f)]


def load_freight() -> dict[str, dict]:
    """US Gulf to Japan freight by month from sourced points; blank months interpolated linearly."""
    import pandas as pd

    df = pd.read_csv(CONTENT / "freight_usgc_japan.csv", dtype={"month": str})
    df["interpolated"] = df["usd_t"].isna()
    df["usd_t"] = df["usd_t"].interpolate()
    return {r.month: {"usd_t": round(float(r.usd_t), 1), "interpolated": bool(r.interpolated)} for r in df.itertuples()}


def build() -> dict:
    prices = read_json("propane_prices.json")
    if not prices:
        raise RuntimeError("propane_prices.json missing: run eia_prices.py first")
    belvieu = {m["month"]: m["value"] for m in prices["monthly"]}
    cp = load_cp()
    p = defaults()
    freight = load_freight()
    ratio = p["freight_prince_rupert_japan_usd_t"] / p["freight_usgc_japan_usd_t"]
    history = []
    for row in cp:
        if row["cp"] is None or row["month"] not in belvieu:
            history.append({"month": row["month"], "cp_usd_t": row["cp"], "belvieu_cpg": belvieu.get(row["month"]), "pending": True})
            continue
        f = freight.get(row["month"])
        pm = dict(p)
        if f:  # historical freight; Prince Rupert keeps the same ratio to the Gulf rate
            pm["freight_usgc_japan_usd_t"] = f["usd_t"]
            pm["freight_prince_rupert_japan_usd_t"] = f["usd_t"] * ratio
        r = arb(row["cp"], belvieu[row["month"]], pm)
        history.append({"month": row["month"], "cp_usd_t": row["cp"], "belvieu_cpg": belvieu[row["month"]],
                        "freight_usgc_usd_t": pm["freight_usgc_japan_usd_t"], "freight_interpolated": bool(f and f["interpolated"]),
                        "a_spread": r["a_spread"], "b_spread": r["b_spread"], "winner": r["winner"]})
    latest_cp = next(r for r in reversed(cp) if r["cp"] is not None)
    latest_belvieu = prices["daily"][-1]
    return {
        "source": "Derived: Saudi Aramco propane CP (public announcements) and EIA Mont Belvieu propane spot; freight, fees and rail from assumptions.json",
        "source_url": "https://www.eia.gov/dnav/pet/pet_pri_spt_s1_d.htm",
        "retrieved_at": now_iso(),
        "units": "US$/bbl",
        "conversions": A["conversions"],
        "cp": cp,
        "latest": {"cp_month": latest_cp["month"], "cp_usd_t": latest_cp["cp"], "belvieu_date": latest_belvieu["period"],
                   "belvieu_cpg": latest_belvieu["value"], **arb(latest_cp["cp"], latest_belvieu["value"], p)},
        "history": history,
        "history_note": ("Monthly CP vs that month's average Mont Belvieu spot. US Gulf freight follows dated public "
                         "points (Clarksons 2025 average, RBN, Baltic via Alupetra; gaps interpolated); Prince Rupert freight "
                         "keeps today's ratio to it. Terminal fees, rail and the Conway diff are held at today's assumptions."),
    }


if __name__ == "__main__":
    d = build()
    write_json("arb.json", d)
    L = d["latest"]
    print(f"arb.json: CP {L['cp_month']} ${L['cp_usd_t']}/t, Belvieu {L['belvieu_cpg']} c/gal ({L['belvieu_date']}): "
          f"Gulf spread {L['a_spread']:+.2f} $/bbl, West Coast spread {L['b_spread']:+.2f} $/bbl -> {L['winner']} by {L['margin']:.2f}")

"""Canadian natural gas production and propane from gas processing plants (Statistics Canada, monthly).

Tables (Web Data Service, no key):
  25-10-0086-01 Natural gas supply and disposition, monthly: Canada, Marketable production, cubic metres
  25-10-0036-01 Natural gas liquids and sulphur products from processing plants, monthly supply:
                Canada / Alberta, Propane (British Columbia is not published) (cubic metres)
The WDS rejects latestN >= 96 (Dec 2026), so 84 months are requested.
"""
from __future__ import annotations

import calendar

import requests

from common import now_iso, write_json

WDS = "https://www150.statcan.gc.ca/t1/wds/rest/getDataFromCubePidCoordAndLatestNPeriods"
M3_PER_BCF = 28.316846592e6
BBL_PER_M3 = 6.2898
N = 84

SERIES = {
    "gas_marketable": (25100086, "1.8.1.0.0.0.0.0.0.0"),
    "propane_canada": (25100036, "1.4.0.0.0.0.0.0.0.0"),
    "propane_alberta": (25100036, "4.4.0.0.0.0.0.0.0.0"),
}


def fetch(pid: int, coord: str) -> list[tuple[str, float]]:
    r = requests.post(WDS, json=[{"productId": pid, "coordinate": coord, "latestN": N}], timeout=60)
    r.raise_for_status()
    body = r.json()
    o = body[0]["object"]
    out = []
    for p in o["vectorDataPoint"]:
        if p["value"] is None:
            continue
        scale = 10 ** int(p.get("scalarFactorCode") or 0)  # 3 = thousands
        out.append((p["refPer"][:7], float(p["value"]) * scale))
    if not out:
        raise RuntimeError(f"StatCan {pid} {coord}: no data")
    return out


def days(ym: str) -> int:
    y, m = map(int, ym.split("-"))
    return calendar.monthrange(y, m)[1]


def build() -> dict:
    raw = {k: fetch(*v) for k, v in SERIES.items()}
    gas = [{"month": m, "bcfd": round(v / M3_PER_BCF / days(m), 2)} for m, v in raw["gas_marketable"]]
    prop = {k: {m: v * BBL_PER_M3 / days(m) / 1000 for m, v in raw[k]} for k in ("propane_canada", "propane_alberta")}
    months = sorted(prop["propane_canada"])
    propane = [{"month": m, "canada_kbd": round(prop["propane_canada"][m], 1), "alberta_kbd": round(prop["propane_alberta"].get(m, 0), 1)} for m in months]
    return {
        "source": "Statistics Canada, tables 25-10-0086-01 (marketable natural gas production) and 25-10-0036-01 (propane from gas processing plants)",
        "source_url": "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=2510008601",
        "retrieved_at": now_iso(),
        "units": "gas: billion cubic feet per day; propane: thousand barrels per day",
        "as_of": max(gas[-1]["month"], propane[-1]["month"]),
        "gas": gas,
        "propane": propane,
    }


if __name__ == "__main__":
    d = build()
    write_json("canada_gas.json", d)
    print(f"canada_gas.json: gas {d['gas'][-1]}, propane {d['propane'][-1]}")

"""US weekly propane/propylene balance from the EIA Weekly Petroleum Status Report.

Series IDs verified against the EIA API v2 facet listing (routes petroleum/sum/sndw
and petroleum/stoc/wstk), Dec 2026:
  WPRSTUS1                    U.S. propane/propylene ending stocks excl. propylene at terminal (kb);
                              the headline WPSR number, continuous since 2018. (W_EPLLPZ_SAE_NUS_MBBL,
                              the spec's suggestion, stopped in Apr 2020 when EIA changed the basis.)
  WPRSTP21                    Midwest (PADD 2) ending stocks, same basis (kb)
  WPRSTP31                    Gulf Coast (PADD 3) ending stocks, same basis (kb)
  WPRTP_NUS_2                 U.S. refiner, blender and gas plant net production (kb/d)
  WPRIM_NUS-Z00_2             U.S. imports of propane and propylene (kb/d)
  W_EPLLPZ_EEX_NUS-Z00_MBBLD  U.S. exports of propane (kb/d)
  WPRUP_NUS_2                 U.S. product supplied of propane and propylene (kb/d)
"""
from __future__ import annotations

from common import eia_series, now_iso, write_json

START = "2018-01-01"  # 5-year band + 3 back-test winters need ~7 seasons

SERIES = {
    "stocks": ("petroleum/stoc/wstk", "WPRSTUS1", "thousand barrels"),
    "stocks_padd2": ("petroleum/stoc/wstk", "WPRSTP21", "thousand barrels"),
    "stocks_padd3": ("petroleum/stoc/wstk", "WPRSTP31", "thousand barrels"),
    "production": ("petroleum/sum/sndw", "WPRTP_NUS_2", "thousand barrels per day"),
    "imports": ("petroleum/sum/sndw", "WPRIM_NUS-Z00_2", "thousand barrels per day"),
    "exports": ("petroleum/sum/sndw", "W_EPLLPZ_EEX_NUS-Z00_MBBLD", "thousand barrels per day"),
    "product_supplied": ("petroleum/sum/sndw", "WPRUP_NUS_2", "thousand barrels per day"),
}


def build() -> dict:
    out = {
        "source": "U.S. Energy Information Administration, Weekly Petroleum Status Report (API v2)",
        "source_url": "https://www.eia.gov/petroleum/supply/weekly/",
        "retrieved_at": now_iso(),
        "units": "stocks in thousand barrels; flows in thousand barrels per day",
        "series": {},
    }
    for key, (route, sid, units) in SERIES.items():
        out["series"][key] = {"id": sid, "units": units, "data": eia_series(route, sid, "weekly", START)}
    out["as_of"] = out["series"]["stocks"]["data"][-1]["period"]
    return out


if __name__ == "__main__":
    d = build()
    write_json("propane_weekly.json", d)
    s = d["series"]["stocks"]["data"][-1]
    print(f"propane_weekly.json: week ending {s['period']}, US stocks {s['value'] / 1000:.1f} million bbl")

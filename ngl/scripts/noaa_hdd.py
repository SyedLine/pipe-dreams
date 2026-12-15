"""US heating degree days weighted by households that heat with bottled or tank LP gas (NOAA CPC).

Source: NOAA Climate Prediction Center, population-weighted daily degree days,
https://ftp.cpc.ncep.noaa.gov/htdocs/degree_days/weighted/daily_data/<year>/BottledTankLPGas.Heating.txt
(CONUS row; weights = 2010 ACS households heating with bottled/tank/LP gas). Daily values are
summed to EIA weeks (Saturday to Friday, labelled by the Friday) so they line up with the WPSR.
"""
from __future__ import annotations

from datetime import date, timedelta

import requests

from common import now_iso, write_json

BASE = "https://ftp.cpc.ncep.noaa.gov/htdocs/degree_days/weighted/daily_data/{y}/BottledTankLPGas.Heating.txt"
FIRST_YEAR = 2014  # 10 normal seasons before the oldest back-test winter


def fetch_year(y: int) -> dict[str, float]:
    r = requests.get(BASE.format(y=y), headers={"User-Agent": "pipe-dreams-data-refresh"}, timeout=60)
    r.raise_for_status()
    lines = r.text.splitlines()
    head = next(l for l in lines if l.startswith("Region|")).split("|")[1:]
    conus = next(l for l in lines if l.startswith("CONUS|")).split("|")[1:]
    return {f"{d[:4]}-{d[4:6]}-{d[6:]}": float(v) for d, v in zip(head, conus) if v.strip() not in ("", "-9999")}


def build() -> dict:
    daily: dict[str, float] = {}
    for y in range(FIRST_YEAR, date.today().year + 1):
        daily.update(fetch_year(y))
    days = sorted(daily)
    # EIA week ending Friday: sum Saturday..Friday; only complete weeks
    weekly = []
    d = date.fromisoformat(days[0])
    d += timedelta(days=(4 - d.weekday()) % 7)  # first Friday
    last = date.fromisoformat(days[-1])
    while d <= last:
        span = [(d - timedelta(days=k)).isoformat() for k in range(7)]
        if all(s in daily for s in span):
            weekly.append({"period": d.isoformat(), "value": round(sum(daily[s] for s in span), 1)})
        d += timedelta(days=7)
    return {
        "source": "NOAA Climate Prediction Center, daily heating degree days weighted by households heating with bottled/tank LP gas (CONUS)",
        "source_url": "https://ftp.cpc.ncep.noaa.gov/htdocs/degree_days/weighted/daily_data/",
        "retrieved_at": now_iso(),
        "units": "heating degree days (°F) per EIA week",
        "as_of": days[-1],
        "daily_last_14": [{"period": s, "value": daily[s]} for s in days[-14:]],
        "weekly": weekly,
    }


if __name__ == "__main__":
    out = build()
    write_json("hdd.json", out)
    print(f"hdd.json: {len(out['weekly'])} weeks, daily data to {out['as_of']}, last week {out['weekly'][-1]}")

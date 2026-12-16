"""World LPG balance: the big Asian buyers (China, Japan, Korea, India) and who supplies them.

Two free public sources, no key:

1. JODI Oil World Database (secondary products CSV, monthly, kb/d). Each country's own LPG
   balance: refinery output, receipts from gas plants ("other sources"), imports, exports, demand.
   Covers the US, China, Japan, Korea and India. Qatar, Russia, the UAE and Iran publish nothing
   to JODI, and Saudi Arabia reports refinery LPG only (exports show as zero), so JODI cannot
   measure the big Middle East sellers.

2. UN Comtrade public preview API (monthly, HS 271112 propane + 271113 butanes, imports by
   origin). The buyers' own customs records show how much each seller shipped to them ("mirror
   trade"). That is how the Middle East and Russia are measured here. Japan and India report
   monthly; Korea reports with gaps; China's monthly detail is not in the free API.

Caches (committed, small): ngl/raw/jodi/lpg_<year>.csv (filtered rows) and
ngl/raw/comtrade/<reporter>_<yyyymm>.json (raw origin rows). Each run refreshes the current and
previous JODI years, the last 6 Comtrade months (revisions) and any unreported month in the last 12
(late reports). The free preview API rate-limits hard, so calls are spaced and retried.
"""
from __future__ import annotations

import csv
import io
import json
import time
from datetime import date

import requests

from common import RAW, now_iso

UA = {"User-Agent": "pipe-dreams-ngl/1.0 (public-data research script)"}

# ---------- JODI ----------
JODI_URL = "https://www.jodidata.org/_resources/files/downloads/oil-data/annual-csv/secondary/{name}.csv"
JODI_COUNTRIES = {"US": "United States", "CN": "China", "JP": "Japan", "KR": "South Korea", "IN": "India"}
JODI_FLOWS = {"REFGROUT": "refinery", "RECEIPTS": "gas_plants", "TOTIMPSB": "imports", "TOTEXPSB": "exports", "TOTDEMO": "demand"}
JODI_START = 2021


def _jodi_year(year: int, refresh: bool) -> list[dict]:
    cache = RAW / "jodi" / f"lpg_{year}.csv"
    if cache.exists() and not refresh:
        return list(csv.DictReader(cache.open()))
    name = f"secondaryyear{year}" if year == date.today().year else str(year)
    r = requests.get(JODI_URL.format(name=name), headers=UA, timeout=180)
    r.raise_for_status()
    rows = []
    for x in csv.DictReader(io.StringIO(r.text)):
        if x["ENERGY_PRODUCT"] == "LPG" and x["UNIT_MEASURE"] == "KBD" and x["REF_AREA"] in JODI_COUNTRIES and x["FLOW_BREAKDOWN"] in JODI_FLOWS:
            rows.append({"country": x["REF_AREA"], "month": x["TIME_PERIOD"], "flow": JODI_FLOWS[x["FLOW_BREAKDOWN"]],
                         "kbd": x["OBS_VALUE"], "assessment": x["ASSESSMENT_CODE"]})
    if not rows:
        raise RuntimeError(f"JODI {year}: no LPG rows")
    cache.parent.mkdir(parents=True, exist_ok=True)
    with cache.open("w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    return rows


def jodi() -> dict:
    this = date.today().year
    rows = []
    for y in range(JODI_START, this + 1):
        rows += _jodi_year(y, refresh=y >= this - 1)
    out: dict[str, dict[str, dict]] = {c: {} for c in JODI_COUNTRIES}
    for x in rows:
        try:
            v = float(x["kbd"])
        except ValueError:
            continue  # "-" or "x": not reported
        out[x["country"]].setdefault(x["month"], {})[x["flow"]] = round(v, 1)
    series = {}
    for c, months in out.items():
        rows_c = []
        for m in sorted(months):
            f = months[m]
            if not all(k in f for k in ("demand", "imports", "exports", "refinery")):
                continue
            domestic = f["refinery"] + f.get("gas_plants", 0)
            rows_c.append({"month": m, "demand": f["demand"], "domestic": round(domestic, 1), "refinery": f["refinery"],
                           "gas_plants": f.get("gas_plants", 0), "imports": f["imports"], "exports": f["exports"],
                           # demand - (domestic + imports - exports): stock change and statistical difference
                           "other": round(f["demand"] - (domestic + f["imports"] - f["exports"]), 1)})
        series[c] = rows_c
    return series


# ---------- UN Comtrade mirror trade ----------
CT_URL = "https://comtradeapi.un.org/public/v1/preview/C/M/HS"
# China (156) is left out: its monthly detail is not in the free preview data (checked Dec 2026)
REPORTERS = {"JP": 392, "KR": 410, "IN": 699}
CT_START = (2024, 1)
BBL_PER_T = {"271112": 12.4, "271113": 10.8}  # propane, butanes (approximate densities)
ORIGINS = {  # Comtrade partner codes -> groups shown on the site
    842: "US", 124: "Canada",
    634: "Qatar", 682: "Saudi Arabia", 784: "UAE", 414: "Kuwait", 364: "Iran", 512: "Oman", 368: "Iraq", 48: "Bahrain",
    643: "Russia", 36: "Australia",
}
MIDEAST = {"Qatar", "Saudi Arabia", "UAE", "Kuwait", "Iran", "Oman", "Iraq", "Bahrain"}


def _group(origin: str) -> str:
    return "Middle East" if origin in MIDEAST else origin if origin in ("US", "Canada", "Russia") else "Other"


def _months(start: tuple[int, int], end: tuple[int, int]) -> list[str]:
    y, m = start
    out = []
    while (y, m) <= end:
        out.append(f"{y}{m:02d}")
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    return out


def _kg(x: dict) -> float:
    # Some rows carry the weight in altQty (kg) with netWgt empty, notably the World total
    for k in ("netWgt", "altQty", "qty"):
        v = x.get(k)
        if v:
            return float(v)
    return 0.0


class QuotaExceeded(RuntimeError):
    pass


def _ct_fetch(reporter: int, period: str, flow: str = "M") -> dict:
    """Raw partner rows for one reporter-month: [{cmd, partner, kg}] plus the reported World total.
    flow M = imports by origin, X = exports by destination."""
    params = {"reporterCode": reporter, "period": period, "cmdCode": "271112,271113", "flowCode": flow}
    for attempt in range(8):
        r = requests.get(CT_URL, params=params, headers=UA, timeout=60)
        if r.status_code == 429:
            time.sleep(6 * (attempt + 1))
            continue
        if r.status_code == 403 and "quota" in r.text.lower():
            raise QuotaExceeded("Comtrade daily quota exceeded")
        r.raise_for_status()
        body = r.json()
        if body.get("error"):
            raise RuntimeError(f"Comtrade {reporter} {period}: {body['error']}")
        rows, world = [], {}
        for x in body.get("data") or []:
            # Totals only: all customs regimes, all transport modes, no second partner
            if x.get("customsCode") not in (None, "C00") or x.get("motCode") not in (None, 0) or x.get("partner2Code") not in (None, 0):
                continue
            if x["partnerCode"] == 0:
                world[x["cmdCode"]] = _kg(x)
            else:
                rows.append({"cmd": x["cmdCode"], "partner": x["partnerCode"], "kg": _kg(x)})
        return {"reported": bool(rows), "world_kg": world, "rows": rows}
    raise QuotaExceeded(f"Comtrade {reporter} {period}: still rate limited after retries")


DESTS = {842: "US", 156: "China", 392: "Japan", 410: "Korea", 699: "India", 484: "Mexico"}


def _ct_summary(raw: dict, names: dict[int, str] = ORIGINS) -> dict:
    days = 30.4375
    by: dict[str, float] = {}
    for x in raw["rows"]:
        g = names.get(x["partner"], "Other")
        by[g] = by.get(g, 0) + x["kg"] / 1e6 * BBL_PER_T[x["cmd"]] / days
    total = sum(by.values())
    return {"total_kbd": round(total, 1), "by_origin_kbd": {k: round(v, 1) for k, v in sorted(by.items(), key=lambda t: -t[1])}}


# Each series: (cache prefix, reporter code, flow). CAX = Canada's own exports by destination.
CT_SERIES = [("JP", 392, "M"), ("KR", 410, "M"), ("IN", 699, "M"), ("CAX", 124, "X")]


def comtrade() -> tuple[dict, dict, str | None]:
    """Monthly imports by origin per buyer, plus Canada's exports by destination. The free API has
    a daily quota: when it runs out, the run keeps every cached month and stops asking (the next
    run fills the rest)."""
    today = date.today()
    end = (today.year, today.month - 1) if today.month > 1 else (today.year - 1, 12)
    months = _months(CT_START, end)
    recent = set(months[-6:])
    out = {}
    calls = 0
    quota: str | None = None
    for code, rep, flow in CT_SERIES:
        rows = []
        for p in months:
            cache = RAW / "comtrade" / f"{code}_{p}.json"
            cached = json.loads(cache.read_text()) if cache.exists() else None
            # Re-ask for recent months (revisions) and unreported months in the last year (late reports)
            want = cached is None or p in recent or (not cached["reported"] and p >= months[-12])
            if want and not quota:
                if calls:
                    time.sleep(2.5)
                try:
                    cached = _ct_fetch(rep, p, flow)
                    calls += 1
                    cache.parent.mkdir(parents=True, exist_ok=True)
                    cache.write_text(json.dumps(cached, indent=1) + "\n")
                except QuotaExceeded as e:
                    quota = str(e)
            if cached and cached["reported"]:
                rows.append({"month": f"{p[:4]}-{p[4:]}", **_ct_summary(cached, DESTS if flow == "X" else ORIGINS)})
        out[code] = rows
    print(f"comtrade: {calls} calls" + (f"; stopped early: {quota}" if quota else ""))
    cax = out.pop("CAX")
    return out, {r["month"]: r["by_origin_kbd"] for r in cax}, quota


BUYER_DEST = {"JP": "Japan", "KR": "Korea", "IN": "India"}


def reassign_canada(ct: dict, cax: dict) -> dict:
    """Japan's customs record no Canadian propane from June 2025, while Canada's own export records
    show cargoes to Japan every month, and Japan's total equals its 'US' line. So when a buyer's
    record shows no Canada but Canada reports shipments to that buyer, that volume is moved from
    the buyer's US line to Canada (capped at the US line) and the month is flagged."""
    for code, rows in ct.items():
        dest = BUYER_DEST[code]
        for r in rows:
            by = r["by_origin_kbd"]
            ca = cax.get(r["month"], {}).get(dest, 0)
            if by.get("Canada", 0) < 1 and ca > 2 and by.get("US", 0) > 0:
                moved = round(min(ca, by["US"]), 1)
                by["US"] = round(by["US"] - moved, 1)
                by["Canada"] = moved
                r["canada_reassigned_kbd"] = moved
            r["by_origin_kbd"] = dict(sorted(by.items(), key=lambda t: -t[1]))
    return ct


def canada_exports(cax: dict) -> dict:
    rows = [{"month": m, **v} for m, v in sorted(cax.items())]
    def avg(rs: list[dict]) -> dict:
        keys = {k for r in rs for k in r if k != "month"}
        return {k: round(sum(r.get(k, 0) for r in rs) / len(rs), 1) for k in keys} if rs else {}
    return {"rows": rows[-24:], "last12": avg(rows[-12:]), "prior12": avg(rows[-24:-12]),
            "last12_from": rows[-12]["month"] if len(rows) >= 12 else None, "last12_to": rows[-1]["month"] if rows else None,
            "source": "UN Comtrade, Canada's reported exports by destination, HS 271112 + 271113"}


# ---------- sellers, as the buyers see them ----------
def _shift(ym: str, n: int) -> str:
    y, m = int(ym[:4]), int(ym[5:])
    k = y * 12 + (m - 1) + n
    return f"{k // 12}-{k % 12 + 1:02d}"


def sellers(ct: dict) -> dict:
    """Each origin's shipments into Japan, Korea and India: average kb/d over the last 12 months
    (ending at the latest month Japan or India reports) vs the 12 before; a buyer needs 6 reported
    months in each window to be included. A buyer's average
    uses only the months it reported, so Korea's gaps do not count as zero."""
    end = max(ct[c][-1]["month"] for c in ("JP", "IN") if ct.get(c))
    win = [_shift(end, -i) for i in range(11, -1, -1)]
    prior = [_shift(m, -12) for m in win]

    def avg(code: str, months: list[str]) -> tuple[dict, int]:
        rs = [r for r in ct.get(code, []) if r["month"] in months]
        out: dict[str, float] = {}
        for r in rs:
            for g, v in r["by_origin_kbd"].items():
                out[g] = out.get(g, 0) + v / len(rs)
        return out, len(rs)

    rows: dict[str, dict] = {}
    reported = {}
    for code in ("JP", "KR", "IN"):
        now, n_now = avg(code, win)
        before, n_before = avg(code, prior)
        reported[code] = {"last12": n_now, "prior12": n_before}
        if n_now < 6 or n_before < 6:
            continue  # too few reported months to average (e.g. not yet backfilled)
        for g in set(now) | set(before):
            r = rows.setdefault(g, {"origin": g, "last12": 0.0, "prior12": 0.0, "by_buyer": {}})
            r["last12"] += now.get(g, 0)
            r["prior12"] += before.get(g, 0)
            r["by_buyer"][code] = round(now.get(g, 0), 1)
    out = sorted(({**r, "last12": round(r["last12"], 1), "prior12": round(r["prior12"], 1),
                   "group": _group(r["origin"])}
                  for r in rows.values()), key=lambda r: -r["last12"])
    included = [c for c, n in reported.items() if n["last12"] >= 6 and n["prior12"] >= 6]
    return {"window": [win[0], win[-1]], "prior_window": [prior[0], prior[-1]], "months_reported": reported, "included": included, "rows": out}


# ---------- build ----------
def _avg(rows: list[dict], key: str) -> float | None:
    v = [r[key] for r in rows if r.get(key) is not None]
    return round(sum(v) / len(v), 1) if v else None


def build() -> dict:
    jd = jodi()
    ct, cax, quota = comtrade()
    ct = reassign_canada(ct, cax)

    buyers = ["CN", "JP", "KR", "IN"]
    # Asia total: buyers reporting within 3 months of the freshest one (India's JODI data can lag
    # far behind); the latest month they all share, vs the same month a year earlier.
    latest = {c: jd[c][-1]["month"] for c in buyers if jd[c]}
    newest = max(latest.values())
    current = [c for c in buyers if c in latest and _shift(newest, -3) <= latest[c]]
    lagging = {c: latest.get(c) for c in buyers if c not in current}
    common = set.intersection(*[{r["month"] for r in jd[c]} for c in current])
    asia = None
    if common:
        m = max(common)
        ly = _shift(m, -12)

        def tot(month: str) -> dict | None:
            if month not in common:
                return None
            rs = [next(r for r in jd[c] if r["month"] == month) for c in current]
            return {k: round(sum(r[k] for r in rs), 1) for k in ("demand", "domestic", "imports", "exports", "other")}

        asia = {"month": m, "countries": current, "lagging": lagging, "now": tot(m), "year_ago": tot(ly), "year_ago_month": ly}

    # Each buyer at its own latest month, with the same month a year earlier
    latest_rows = {}
    for c in buyers:
        if not jd[c]:
            continue
        last = jd[c][-1]
        ly = next((r for r in jd[c] if r["month"] == _shift(last["month"], -12)), None)
        latest_rows[c] = {"now": last, "year_ago": ly}

    # Supplier view from the buyers' customs: each origin's shipments to Japan + India (+ Korea when reported)
    supply = {}
    for code, rows in ct.items():
        for r in rows:
            for g, v in r["by_origin_kbd"].items():
                supply.setdefault(g, {}).setdefault(r["month"], {})[code] = v
    # Share of each buyer's imports by group, last 12 reported months vs the 12 before
    shares = {}
    for code, rows in ct.items():
        if len(rows) < 3:
            continue
        def share(rs: list[dict]) -> dict:
            tot_ = sum(r["total_kbd"] for r in rs) or 1
            grp = {"US": 0.0, "Canada": 0.0, "Middle East": 0.0, "Russia": 0.0, "Other": 0.0}
            for r in rs:
                for g, v in r["by_origin_kbd"].items():
                    grp[_group(g)] += v
            return {k: round(v / tot_ * 100, 1) for k, v in grp.items()}
        shares[code] = {"last12": share(rows[-12:]), "prior12": share(rows[-24:-12]) if len(rows) >= 24 else None,
                        "last12_from": rows[-12:][0]["month"], "last12_to": rows[-1]["month"]}

    us = jd["US"]
    return {
        "sellers": sellers(ct),
        "canada_exports": canada_exports(cax),
        "source": "JODI Oil World Database (secondary products, LPG, kb/d); UN Comtrade monthly imports by origin, HS 271112 + 271113 (buyers' customs records)",
        "source_url": "https://www.jodidata.org/oil/database/data-downloads.aspx",
        "retrieved_at": now_iso(),
        "units": "thousand barrels per day (Comtrade tonnes converted at 12.4 bbl/t propane, 10.8 bbl/t butanes)",
        "countries": {c: {"name": n, "latest": jd[c][-1]["month"] if jd[c] else None, "rows": jd[c][-48:]} for c, n in JODI_COUNTRIES.items()},
        "asia": asia,
        "latest": latest_rows,
        "us_exports_12m_kbd": _avg(us[-12:], "exports"),
        "us_exports_prior12_kbd": _avg(us[-24:-12], "exports"),
        "imports_by_origin": {c: {"name": JODI_COUNTRIES[c], "rows": rows[-36:]} for c, rows in ct.items()},
        "origin_shares": shares,
        "mideast": sorted(MIDEAST),
        "coverage": {
            "jodi_missing": ["Qatar", "Russia", "UAE", "Iran"],
            "jodi_partial": {"Saudi Arabia": "refinery LPG only; gas-plant output and exports not reported"},
            "comtrade_monthly": {c: (rows[-1]["month"] if rows else None) for c, rows in ct.items()},
            "comtrade_note": quota,
        },
    }


if __name__ == "__main__":
    from common import write_json
    d = build()
    write_json("global_lpg.json", d)
    a = d["asia"]
    print("asia", a and a["month"], a and a["countries"], a and a["now"], a and a["year_ago"])
    for c, v in d["countries"].items():
        print(c, v["latest"], v["rows"][-1] if v["rows"] else None)
    print("comtrade latest", d["coverage"]["comtrade_monthly"])
    print(json.dumps(d["origin_shares"], indent=1))

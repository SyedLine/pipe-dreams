"""Canadian propane exports by transport mode and destination, from the Canada Energy Regulator
Commodity Statistics app (https://apps.cer-rec.gc.ca/CommodityStatistics/).

The app is an ASP.NET form with an Excel export and no stable file URL, so this script submits
the same form a browser would (commodity NGL, report, Propane, date range, Excel) and parses the
returned .xls. No header spoofing: requests identify as pipe-dreams-data-refresh. Each download is
also saved to ngl/raw/ with the retrieval date, so a failed run can be re-parsed from the local file.
Units in the source: m3 at 15 C; converted to kb/d with 6.2898 bbl per m3 and days in month.
"""
from __future__ import annotations

import calendar
import io
import html
import re
from datetime import date

import pandas as pd
import requests

from common import RAW, now_iso, write_json

BASE = "https://apps.cer-rec.gc.ca/CommodityStatistics/"
FORM = BASE + "Statistics.aspx?language=english"
UA = {"User-Agent": "pipe-dreams-data-refresh"}
BBL_PER_M3 = 6.2898
REPORT_MODE, REPORT_DEST = "178", "179"
MODES = {"Railway": "rail", "Pipeline": "pipeline", "Truck": "truck", "Marine": "marine"}
START = "2021-01-01 12:00:00 AM"


def _hidden(page: str) -> dict:
    out = {}
    for m in re.finditer(r'<input[^>]*type="hidden"[^>]*>', page):
        n, v = re.search(r'name="([^"]+)"', m.group(0)), re.search(r'value="([^"]*)"', m.group(0))
        if n:
            out[n.group(1)] = html.unescape(v.group(1)) if v else ""
    return out


def _latest_month(page: str) -> str:
    sel = re.search(r'name="ctl00\$MainContent\$ddlTo"[^>]*>(.*?)</select>', page, re.S)
    return re.findall(r'<option[^>]*value="([^"]*)"', sel.group(1))[0]


def download(report: str, extra: dict) -> tuple[bytes, str]:
    s = requests.Session()
    s.headers.update(UA)
    page = s.get(FORM, timeout=60).text
    d = _hidden(page) | {"__EVENTTARGET": "ctl00$MainContent$rdoCommoditySystem$2", "ctl00$MainContent$rdoCommoditySystem": "NGL"}
    page = s.post(FORM, data=d, timeout=60).text
    d = _hidden(page) | {"__EVENTTARGET": "ctl00$MainContent$lbReportName", "ctl00$MainContent$rdoCommoditySystem": "NGL",
                         "ctl00$MainContent$lbReportName": report}
    page = s.post(FORM, data=d, timeout=60).text
    latest = _latest_month(page)
    d = _hidden(page) | {"__EVENTTARGET": "", "ctl00$MainContent$rdoCommoditySystem": "NGL", "ctl00$MainContent$lbReportName": report,
                         "ctl00$MainContent$rdoNGLCommodity": "PR", "ctl00$MainContent$ddlFrom": START,
                         "ctl00$MainContent$ddlTo": latest, "ctl00$MainContent$rdoReportFormat": "Excel",
                         "ctl00$MainContent$btnView": "View"} | extra
    s.post(FORM, data=d, timeout=120)
    r = s.get(BASE + "ViewReport.aspx", timeout=180)
    r.raise_for_status()
    if "excel" not in r.headers.get("content-type", ""):
        raise RuntimeError(f"CER report {report}: expected Excel, got {r.headers.get('content-type')}")
    return r.content, latest


def parse(xls: bytes) -> tuple[list[str], pd.DataFrame]:
    """Rows = months ('October-2023'), columns from the header row that starts with 'Units:'."""
    df = pd.read_excel(io.BytesIO(xls), header=None, engine="xlrd")
    hdr = next(i for i in range(len(df)) if str(df.iloc[i, 1]).startswith("Units"))
    cols = {j: str(df.iloc[hdr, j]).strip() for j in range(df.shape[1]) if pd.notna(df.iloc[hdr, j]) and j > 1}
    rows = []
    for i in range(hdr + 1, len(df)):
        label = str(df.iloc[i, 1])
        m = re.match(r"([A-Za-z]+)-(\d{4})$", label.strip())
        if not m:
            continue
        name = m.group(1)[:3]
        mon = list(calendar.month_abbr).index(name)  # reports use 'October-2023' or 'Oct-2023'
        rows.append({"month": f"{m.group(2)}-{mon:02d}", **{c: float(df.iloc[i, j]) if pd.notna(df.iloc[i, j]) else 0.0 for j, c in cols.items()}})
    return list(cols.values()), pd.DataFrame(rows).set_index("month")


def kbd(m3: float, month: str) -> float:
    y, m = map(int, month.split("-"))
    return m3 * BBL_PER_M3 / calendar.monthrange(y, m)[1] / 1000


def build() -> dict:
    stamp = date.today().isoformat()
    RAW.mkdir(parents=True, exist_ok=True)
    for old in RAW.glob("cer_propane_exports_*.xls"):  # keep only the latest dated copy of each report
        old.unlink()
    by_mode, latest = {}, None
    for cer_name, key in MODES.items():
        blob, latest = download(REPORT_MODE, {"ctl00$MainContent$ddlTransportationType": cer_name})
        (RAW / f"cer_propane_exports_{key}_{stamp}.xls").write_bytes(blob)
        _, df = parse(blob)
        by_mode[key] = df["Canada"] if "Canada" in df.columns else df.sum(axis=1)
    blob, _ = download(REPORT_DEST, {})
    (RAW / f"cer_propane_exports_by_destination_{stamp}.xls").write_bytes(blob)
    dest_cols, dest = parse(blob)

    months = sorted(set().union(*[s.index for s in by_mode.values()]))
    mode_rows = [{"month": m, **{k: round(kbd(float(s.get(m, 0.0)), m), 1) for k, s in by_mode.items()}} for m in months]
    for r in mode_rows:
        r["total"] = round(sum(r[k] for k in MODES.values()), 1)

    return {
        "source": "Canada Energy Regulator, Commodity Statistics: NGL export volume by transport mode and by destination (Propane)",
        "source_url": FORM,
        "retrieved_at": now_iso(),
        "units": "thousand barrels per day (converted from m3 at 15 C; 6.2898 bbl/m3)",
        "as_of": latest.split(" ")[0][:7],
        "by_mode": mode_rows,
        "destination_columns": dest_cols,
        "by_destination": [{"month": m, **{c: round(kbd(v, m), 2) for c, v in row.items()}} for m, row in dest.iterrows()],
    }


if __name__ == "__main__":
    d = build()
    write_json("canada_exports.json", d)
    last = d["by_mode"][-1]
    print(f"canada_exports.json: {last['month']} total {last['total']} kb/d "
          f"(rail {last['rail']}, pipeline {last['pipeline']}, truck {last['truck']}, marine {last['marine']}); "
          f"destination columns: {d['destination_columns']}")

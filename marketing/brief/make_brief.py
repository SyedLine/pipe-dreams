"""One-page Pipe Dreams crude brief (PDF), framed for a crude scheduling role.

    1. npm run build && npx vite preview --port 4173      (site served locally)
    2. node capture.mjs                                   (map image + live leaderboard text -> assets/)
    3. ../../ngl/.venv/bin/python make_brief.py
Every number comes from public/data.json or the live leaderboard captured in assets/scrape.json.
Output: Syed_Ahsan_Pipe_Dreams_Crude_Brief.pdf
"""
from __future__ import annotations

import json
import re
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from reportlab.graphics import renderPDF  # noqa: E402
from reportlab.graphics.barcode import qr  # noqa: E402
from reportlab.graphics.shapes import Drawing  # noqa: E402
from reportlab.lib import colors  # noqa: E402
from reportlab.lib.pagesizes import letter  # noqa: E402
from reportlab.lib.styles import ParagraphStyle  # noqa: E402
from reportlab.lib.units import inch  # noqa: E402
from reportlab.pdfgen import canvas  # noqa: E402
from reportlab.platypus import Image, Paragraph, Table, TableStyle  # noqa: E402

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = HERE / "Syed_Ahsan_Pipe_Dreams_Crude_Brief.pdf"
URL = "https://syedline.github.io/pipe-dreams"
LINK = "syedline.github.io/pipe-dreams"

FG, MUTED, SUBTLE, LINE = "#111113", "#5f5f66", "#85858c", "#e4e4e7"
AMBER = "#b86a00"
UP, DOWN = "#15803d", "#c62828"
BLUE, GREEN = "#2a78d6", "#13875f"
MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def fmonth(ym: str) -> str:
    y, m = (int(x) for x in ym.split("-")[:2])
    return f"{MON[m - 1]} {y}"


def money(v: float, signed: bool = False) -> str:
    s = "+" if signed and v >= 0 else ("−" if v < 0 else "")
    return f"{s}${abs(v):.2f}"


def ordinal(n: int) -> str:
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def leaderboard(text: str) -> list[dict]:
    """Parse the map lane board: rank, lane, netback, vs Hardisty."""
    lines = [x.strip() for x in text.splitlines() if x.strip()]
    i = lines.index("VS HARDISTY") + 1
    rows = []
    while i + 5 < len(lines) and lines[i].isdigit():
        rank, _, lane, nb, arrow, vs = lines[i : i + 6]
        num = lambda s: float(s.replace("$", "").replace("−", "-").replace("+", "").replace(",", ""))  # noqa: E731
        rows.append({"rank": int(rank), "lane": lane, "netback": num(nb), "vs": num(vs)})
        i += 6
    return rows


def egress_chart(th: dict, path: Path) -> None:
    fig, axes = plt.subplots(1, 2, figsize=(4.6, 1.75), dpi=300, sharey=False)
    for ax, key, name, col in [(axes[0], "mainline", "Enbridge Mainline", BLUE), (axes[1], "tmx", "Trans Mountain", GREEN)]:
        h = th[key]["history"][-24:]
        x = range(len(h))
        ax.fill_between(x, [r["capacityKbd"] / 1000 for r in h], color=LINE, lw=0, label="Available capacity")
        ax.plot(x, [r["capacityKbd"] / 1000 for r in h], color=SUBTLE, lw=0.8)
        ax.plot(x, [r["throughputKbd"] / 1000 for r in h], color=col, lw=1.6, label="Throughput")
        ax.set_title(name, fontsize=7, color=FG, loc="left", pad=3)
        ticks = [i for i, r in enumerate(h) if r["month"].endswith(("-01", "-07"))]
        ax.set_xticks(ticks, [f"{MON[int(h[i]['month'][5:]) - 1]} {h[i]['month'][2:4]}" for i in ticks])
        ax.set_ylim(0, max(r["capacityKbd"] for r in h) / 1000 * 1.12)
        ax.tick_params(labelsize=5.8, colors=SUBTLE, length=0)
        ax.grid(axis="y", color=LINE, lw=0.5)
        for s in ax.spines.values():
            s.set_visible(False)
    axes[0].set_ylabel("Mb/d", fontsize=6, color=MUTED)
    fig.tight_layout(pad=0.3, w_pad=1.0)
    fig.savefig(path, dpi=300)
    plt.close(fig)


def main() -> None:
    d = json.loads((ROOT / "public" / "data.json").read_text())
    sc = json.loads((HERE / "assets" / "scrape.json").read_text())
    lb = leaderboard(sc["mapText"])
    eg = sc["egress"]
    parity = float(re.search(r"Pipe parity −\$([\d.]+)", eg).group(1))
    rail_be = float(re.search(r"Rail breakeven\n?−\$([\d.]+)", eg).group(1))
    way = int(re.search(r"(\d+)%\nof the way to rail", eg).group(1))
    full_months = re.findall(r"(\d+) of 24 months ≥ 95% full", eg)

    th = d["throughput"]
    ml, tm = th["mainline"]["history"][-1], th["tmx"]["history"][-1]
    ml_pct, tm_pct = ml["throughputKbd"] / ml["capacityKbd"] * 100, tm["throughputKbd"] / tm["capacityKbd"] * 100
    diff = d["wcsDiff"]["value"]
    wti = d["prices"]["wti"]
    fx = d["fx"]["value"]
    tolls = d["tolls"]
    rail = d["assumptions"]["railAllInUsd"]["value"]
    houston = d["assumptions"]["qualityAdjUsd"]["houston"]
    b1, b2 = lb[0], lb[1]
    usgc = next(r for r in lb if r["lane"].startswith("Mainline → US Gulf"))
    mpc = [(p["padd"], r) for p in d["markets"]["refining"]["padds"] for r in p["top"] if "Marathon" in r["operator"]]

    bullets = [
        f"<b>Best exit this month: {b1['lane']}</b> nets <b>{money(b1['netback'])}/bbl</b> back to Hardisty "
        f"({money(b1['vs'], True)} over WCS at Hardisty). {b2['lane']} is only <b>{money(b1['netback'] - b2['netback'])}</b> behind, "
        "so the Midwest-bound pipes are effectively tied and the call comes down to space, not price.",
        f"<b>The export pipes ran {ml_pct:.0f}% (Mainline) and {tm_pct:.0f}% (TMX) full in {fmonth(ml['month'])}</b>: Mainline {ml['throughputKbd']:,} of {ml['capacityKbd']:,} kb/d, "
        f"Trans Mountain {tm['throughputKbd']:,} of {tm['capacityKbd']:,}. The Mainline ran at 95% or more in "
        f"<b>{full_months[0]} of the last 24 months</b>, when apportionment typically bites.",
        f"<b>The Gulf via Mainline ranks {ordinal(usgc['rank'])} of {len(lb)}</b> ({money(usgc['netback'])}) because heavy barrels at Houston are "
        f"discounted ${abs(houston['value']):.0f} to WTI, a record (freight-driven; normal is about ${abs(houston['normal']):.2f}). "
        "Here the destination discount, not the toll, decides the route.",
        f"<b>WCS trades {money(-diff)} to WTI</b> ({fmonth(d['wcsDiff']['asOf'])}), {way}% of the way from pipe parity "
        f"({money(-parity)}) to the rail breakeven ({money(-rail_be)}). With TMX offline, its barrels compete for Mainline and rail space and "
        "the model pushes the differential to the rail breakeven.",
    ]

    W, H = letter
    M = 0.5 * inch
    cv = canvas.Canvas(str(OUT), pagesize=letter)
    cv.setTitle("Pipe Dreams: crude egress and routing brief")
    cv.setAuthor("Syed Ifraz Ahsan")
    cv.setSubject("Western Canadian crude egress, tolls and netbacks, public data")

    def st(size: float, color: str = FG, lead: float | None = None, bold: bool = False) -> ParagraphStyle:
        return ParagraphStyle("s", fontName="Helvetica-Bold" if bold else "Helvetica", fontSize=size, leading=lead or size * 1.3, textColor=colors.HexColor(color))

    def para(text: str, style: ParagraphStyle, x: float, y_top: float, width: float) -> float:
        pr = Paragraph(text, style)
        _, h = pr.wrap(width, H)
        pr.drawOn(cv, x, y_top - h)
        return y_top - h

    # Header with QR
    qs = 0.78 * inch
    q = qr.QrCodeWidget(URL)
    bx = q.getBounds()
    dr = Drawing(qs, qs, transform=[qs / (bx[2] - bx[0]), 0, 0, qs / (bx[3] - bx[1]), 0, 0])
    dr.add(q)
    renderPDF.draw(dr, cv, W - M - qs, H - M - qs + 4)
    cv.linkURL(URL, (W - M - qs, H - M - qs, W - M, H - M), relative=0)
    y = H - M
    cv.setFillColor(colors.HexColor(AMBER))
    cv.setFont("Helvetica-Bold", 8)
    cv.drawString(M, y - 8, "PORTFOLIO PROJECT  ·  CRUDE EGRESS AND ROUTING")
    y -= 14
    tw = W - 2 * M - qs - 10
    y = para("Pipe Dreams: where should a Hardisty heavy barrel go this month?", st(18, FG, 21.5, True), M, y, tw)
    y = para(
        f'<b>Syed Ifraz Ahsan</b> · designed, researched and built end to end · live and adjustable: '
        f'<link href="{URL}" color="{AMBER}"><u>{LINK}</u></link>',
        st(8.5, MUTED), M, y - 3, tw,
    )
    y = para(
        "Seven routes out of Hardisty (Mainline to Chicago and the Gulf, Keystone, Express, TMX to the West Coast and Asia, and rail), each priced "
        "back to Hardisty on filed tolls, destination discounts and freight, then checked against how full the pipes are. It is the question a "
        "crude scheduler answers every nomination cycle: which line, how much space, and what changes when one goes down.",
        st(9, FG, 11.8), M, y - 5, W - 2 * M,
    )
    cv.setStrokeColor(colors.HexColor(LINE))
    cv.setLineWidth(0.8)
    cv.line(M, y - 6, W - M, y - 6)
    y -= 13

    bstyle = ParagraphStyle("b", parent=st(9, FG, 11.8), leftIndent=10, bulletIndent=0)
    for b in bullets:
        pr = Paragraph(b, bstyle, bulletText="•")
        _, h = pr.wrap(W - 2 * M, H)
        pr.drawOn(cv, M, y - h)
        y -= h + 3
    y -= 5

    gap = 0.22 * inch
    # Row 1: map with refineries (left) | route cost table (right)
    raw = plt.imread(HERE / "assets" / "crude_map.png")
    h0, w0 = raw.shape[:2]
    crop = raw[int(h0 * 0.21) : int(h0 * 0.86), 0 : int(w0 * 0.6)]  # routes + refineries; drops empty Arctic and Atlantic
    map_png = HERE / "assets" / "crude_map_crop.png"
    plt.imsave(map_png, crop)
    img = Image(str(map_png))
    lw = (W - 2 * M) * 0.555
    rw = W - 2 * M - lw - gap
    mh = lw * img.imageHeight / img.imageWidth
    top = y
    yl = para("The routes, and the heavy-crude refineries at the end of them", st(10, FG, 12.5, True), M, top, lw)
    yl = para("Largest coking refineries per PADD, sized by crude capacity (kb/d), with operator", st(7.2, SUBTLE), M, yl - 1, lw)
    cv.drawImage(str(map_png), M, yl - mh - 2, lw, mh)
    cv.setStrokeColor(colors.HexColor(LINE))
    cv.rect(M, yl - mh - 2, lw, mh, stroke=1, fill=0)
    yl -= mh + 4
    yl = para(
        "Solid: pipeline; dotted: tanker; ticked: rail. Refineries from the EIA Refinery Capacity Report 2026; amber ring = coker; locations "
        "approximate. Routes schematic. Basemap © OpenStreetMap contributors © CARTO.",
        st(6.4, SUBTLE, 7.9), M, yl, lw,
    )

    xr = M + lw + gap
    yr = para("What each route costs, and nets", st(10, FG, 12.5, True), xr, top, rw)
    yr = para(f"US$/bbl, heavy crude · {fmonth(wti['asOf'])} prices", st(7.2, SUBTLE), xr, yr - 1, rw)
    nb = {r["lane"]: r for r in lb}
    short = {"Keystone → Cushing / Gulf Coast": "Keystone → Cushing*", "Mainline → US Gulf Coast": "Mainline → USGC", "Rail → US Gulf Coast": "Rail → USGC",
             "TMX → US West Coast": "TMX → US West Coast", "Express → Wood River": "Express → Wood River†"}

    def row(lane: str, cost: float) -> list:
        r = nb[lane]
        return [short.get(lane, lane), money(cost), money(r["netback"]), money(r["vs"], True)]

    tmx = tolls["tmxWestridge"]["cadPerBbl"] / fx + d["assumptions"]["hardistyToEdmontonUsd"]["value"]
    order = {
        "Keystone → Cushing / Gulf Coast": tolls["keystoneCushing"]["usdPerBbl"],
        "Mainline → Chicago": tolls["mainlineChicago"]["usdPerBbl"],
        "Express → Wood River": tolls["expressWoodRiver"]["usdPerBbl"],
        "TMX → US West Coast": tmx,
        "TMX → Asia": tmx,
        "Mainline → US Gulf Coast": tolls["mainlineUsgc"]["usdPerBbl"],
        "Rail → US Gulf Coast": rail,
    }
    rows = [["Route (best first)", "Toll", "Netback", "vs Hardisty"]]
    rows += [row(r["lane"], order[r["lane"]]) for r in lb if r["lane"] in order]
    t = Table(rows, colWidths=[rw * 0.43, rw * 0.17, rw * 0.19, rw * 0.21])
    style = [
        ("FONT", (0, 0), (-1, -1), "Helvetica", 7.2),
        ("FONT", (0, 0), (-1, 0), "Helvetica-Bold", 6.7),
        ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor(FG)),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor(MUTED)),
        ("ALIGN", (1, 0), (-1, -1), "RIGHT"),
        ("LINEBELOW", (0, 0), (-1, 0), 0.6, colors.HexColor(LINE)),
        ("BACKGROUND", (0, 1), (-1, 1), colors.HexColor("#fdf3e3")),
        ("TOPPADDING", (0, 0), (-1, -1), 2.4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2.4),
        ("LEFTPADDING", (0, 0), (-1, -1), 2.5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 2.5),
    ]
    for i, r in enumerate(rows[1:], start=1):
        style.append(("TEXTCOLOR", (3, i), (3, i), colors.HexColor(UP if not r[3].startswith("−") else DOWN)))
    t.setStyle(TableStyle(style))
    _, tht = t.wrap(rw, H)
    t.drawOn(cv, xr, yr - tht - 3)
    yr -= tht + 6
    yr = para(
        "Toll = filed pipeline toll (TMX: Edmonton to Westridge at "
        f"C${fx:.4f}/US$ plus a Hardisty transfer, before tanker freight); rail = all-in unit train (PFL, {d['assumptions']['railAllInUsd']['asOf']}). "
        "Mainline to USGC runs via Flanagan South. *Mostly contracted, little spot space. †Express term rate. Tolls from CER and FERC "
        "filings with effective dates, flagged stale after 6 months. Netback = benchmark + heavy-sour discount − toll − freight.",
        st(6.4, SUBTLE, 7.9), xr, yr, rw,
    )
    yr -= 8

    # Egress chart under the table
    chart = HERE / "assets" / "egress.png"
    egress_chart(th, chart)
    yr = para("How close are the pipes to full?", st(10, FG, 12.5, True), xr, yr, rw)
    yr = para(f"Throughput vs available capacity, Mb/d · to {fmonth(ml['month'])}", st(7.2, SUBTLE), xr, yr - 1, rw)
    chh = rw * 1.75 / 4.6
    cv.drawImage(str(chart), xr, yr - chh - 2, rw, chh)
    yr -= chh + 4
    yr = para("Source: CER throughput and capacity open data (Mainline ex-Gretna, all products; TMX system).", st(6.4, SUBTLE, 7.9), xr, yr, rw)
    y = min(yl, yr) - 9

    # Three columns: how it maps to the scheduling job
    cw = (W - 2 * M - 2 * gap) / 3
    names = [r["site"].split(" (")[0].split(",")[0] for _, r in mpc]
    mpc_txt = ", ".join(names[:-1]) + f" and {names[-1]}" if len(names) > 1 else "".join(names)
    cols = [
        ("Capacity and space",
         "Monthly throughput vs available capacity for the Mainline and TMX, with the months each ran 95%+ full. Scenarios replay "
         "2023's full pipes and a TMX outage: lanes re-rank live and rail becomes the marginal exit."),
        ("Cost of each route",
         "Every toll, freight rate and destination discount is a slider with its source and as-of date, so a route change "
         "can be priced in seconds. Tanker freight is fitted to public Aframax assessments; rail to PFL."),
        ("Where the barrel lands",
         f"Refining and coking capacity by PADD and the largest coking refineries, including Marathon's {mpc_txt}, "
         "and the Canadian share of each PADD's crude imports (EIA)."),
    ]
    tops = []
    for i, (h, body) in enumerate(cols):
        x = M + i * (cw + gap)
        cv.setStrokeColor(colors.HexColor(FG))
        cv.setLineWidth(1.2)
        cv.line(x, y, x + cw, y)
        yy = para(h, st(9.4, FG, 11.8, True), x, y - 5, cw)
        yy = para(body, st(8, MUTED, 10.4), x, yy - 1.5, cw)
        tops.append(yy)
    y = min(tops) - 10
    y = para(
        "<b>How it's built.</b> React, TypeScript and MapLibre on GitHub Pages. A scheduled GitHub Action refreshes EIA prices, CER throughput, "
        "Bank of Canada FX and CrudeMonitor quality every 3 days; the Alberta WCS differential refreshes daily from my machine. A failed source keeps "
        "its last good value and is flagged stale. A companion NGL desk (Python pipeline: EIA, CER, StatCan, NOAA, JODI, UN Comtrade) runs weekly.",
        st(8, FG, 10.4), M, y, W - 2 * M,
    )
    if y < M - 2:
        raise SystemExit(f"Layout overflows the page by {M - y:.0f} pt")
    cv.setFillColor(colors.HexColor(SUBTLE))
    cv.setFont("Helvetica", 6.8)
    cv.drawString(M, M - 14, "Public data only (EIA, CER, CER/FERC tariffs, Government of Alberta, Bank of Canada, CrudeMonitor). Not investment advice.")
    cv.drawRightString(W - M, M - 14, LINK)
    cv.showPage()
    cv.save()
    # Same content for the Word version (make_brief_docx.mjs)
    (HERE / "assets" / "brief_content.json").write_text(json.dumps({
        "bullets": bullets, "rows": rows, "marathon": names, "prices_month": fmonth(wti["asOf"]),
        "throughput_month": fmonth(ml["month"]), "fx": fx, "rail_asof": d["assumptions"]["railAllInUsd"]["asOf"],
        "full_months": full_months[0], "url": URL, "link": LINK,
    }, indent=1, ensure_ascii=False))
    print(f"wrote {OUT} (bottom at {y:.0f} pt, margin {M:.0f})")
    for b in bullets:
        print(" -", Paragraph(b, bstyle).getPlainText())


if __name__ == "__main__":
    main()

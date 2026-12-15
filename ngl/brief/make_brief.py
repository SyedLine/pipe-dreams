"""One-page NGL Desk Brief (PDF) built from the current site data in public/ngl-data/.

    cd ngl/brief && ../.venv/bin/python make_brief.py
Inputs: public/ngl-data/*.json and assets/map.png (captured by capture_map.mjs from the live site).
Output: Syed_Ahsan_NGL_Desk_Brief.pdf. Every number is computed from the JSON at run time.
"""
from __future__ import annotations

import json
import sys
from datetime import date, timedelta
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from reportlab.lib import colors  # noqa: E402
from reportlab.lib.pagesizes import letter  # noqa: E402
from reportlab.lib.styles import ParagraphStyle  # noqa: E402
from reportlab.lib.units import inch  # noqa: E402
from reportlab.platypus import Image, Paragraph, Table, TableStyle  # noqa: E402

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
DATA = ROOT / "public" / "ngl-data"
sys.path.insert(0, str(ROOT / "ngl" / "scripts"))
import arb as arbmod  # noqa: E402  (shared conversions + arb formula)

OUT = HERE / "Syed_Ahsan_NGL_Desk_Brief.pdf"
LINK = "syedline.github.io/pipe-dreams/#ngl"

# Site light-theme palette (src/index.css, src/ngl/palette.ts)
FG, MUTED, SUBTLE, LINE = "#111113", "#5f5f66", "#85858c", "#e4e4e7"
AMBER = "#b86a00"  # brand amber, darkened for print contrast
BLUE, ORANGE, GREEN = "#2a78d6", "#d4541f", "#13875f"

MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def fdate(iso: str) -> str:
    y, m, d = (int(x) for x in iso[:10].split("-"))
    return f"{d} {MON[m - 1]} {y}"


def fmonth(ym: str) -> str:
    y, m = (int(x) for x in ym.split("-")[:2])
    return f"{MON[m - 1]} {y}"


def money(v: float, signed: bool = False) -> str:
    s = "+" if signed and v >= 0 else ("−" if v < 0 else "")
    return f"{s}${abs(v):.2f}"


def load() -> dict:
    j = lambda f: json.loads((DATA / f).read_text())  # noqa: E731
    return {"proj": j("propane_projection.json"), "arb": j("arb.json"), "content": j("content.json"), "meta": j("meta.json")}


def inventory_chart(p: dict, path: Path) -> None:
    start = date.fromisoformat(p["season_start"])
    band = p["band"]
    last_week = max(x["week"] for x in p["projection"]["base"])
    fig, ax = plt.subplots(figsize=(7.3, 2.3), dpi=300)
    ax.fill_between([b["week"] for b in band], [b["min"] for b in band], [b["max"] for b in band], color=MUTED, alpha=0.16, lw=0, label="5-year range")
    ax.plot([b["week"] for b in band], [b["avg"] for b in band], color=MUTED, lw=1.1, ls=(0, (1.5, 2.5)), label="5-year average")
    for k, col, lab in [("loose", BLUE, "Loose (mild, exports -5%)"), ("tight", ORANGE, "Tight (cold, exports +5%)"), ("base", FG, "Base (normal weather)")]:
        s = p["projection"][k]
        ax.plot([x["week"] for x in s], [x["value"] for x in s], color=col, lw=1.6, ls=(0, (4, 2.5)), label=lab)
    cur = p["current"]
    ax.plot([x["week"] for x in cur], [x["value"] for x in cur], color=FG, lw=2.2, label=f"{p['season']} season")
    # Direct labels at the end of March
    for k, col in [("tight", ORANGE), ("base", FG), ("loose", BLUE)]:
        v = p["projection"][k][-1]["value"]
        ax.annotate(f"{v:.1f}", (last_week, v), xytext=(4, 0), textcoords="offset points", va="center", fontsize=7, color=col)
    ticks = [w for w in range(last_week + 1) if (start + timedelta(weeks=w)).day <= 7]
    ax.set_xticks(ticks, [MON[(start + timedelta(weeks=w)).month - 1] for w in ticks])
    ax.set_xlim(0, last_week + 3)
    ax.set_ylabel("Million bbl", fontsize=7.5, color=MUTED)
    ax.tick_params(labelsize=7, colors=SUBTLE, length=0)
    ax.grid(axis="y", color=LINE, lw=0.6)
    for s in ax.spines.values():
        s.set_visible(False)
    ax.legend(loc="lower left", bbox_to_anchor=(0, 1.0), fontsize=6.5, ncol=3, frameon=False, labelcolor=MUTED, handlelength=2.2, borderaxespad=0.2, columnspacing=1.4)
    fig.tight_layout(pad=0.3)
    fig.savefig(path, dpi=300)
    plt.close(fig)


def main() -> None:
    d = load()
    p, a, c = d["proj"], d["arb"], d["content"]
    L = a["latest"]
    params = arbmod.defaults()
    r = arbmod.arb(L["cp_usd_t"], L["belvieu_cpg"], params)
    eom = p["end_of_march"]
    wx = p["weather"]
    sc = p["scenarios"]
    vd = c["assumptions"]["voyage_days"]
    west = r["winner"] == "west_coast"
    above = p["vs_5yr_avg_mmb"] >= 0

    bullets = [
        f"<b>US propane stocks are {'long' if above else 'short'} going into winter.</b> {p['latest_mmb']:.1f} million bbl on {fdate(p['as_of'])}, "
        f"<b>{abs(p['vs_5yr_avg_mmb']):.1f} million bbl {'above' if above else 'below'}</b> the 5-year average, helped by a heating season "
        f"{abs(wx['season_to_date']['pct_vs_normal']):.0f}% {'milder' if wx['season_to_date']['pct_vs_normal'] < 0 else 'colder'} than normal so far.",
        f"<b>The base case ends March at {eom['base']:.1f} million bbl</b> (normal weather), against a 5-year average of {eom['five_year_avg_mmb']:.1f}. "
        f"Tight {eom['tight']:.1f} / Loose {eom['loose']:.1f}: the coldest or mildest of the last 10 winters moves it {abs(sc['tight']['weather_mmb']):.0f} to "
        f"{abs(sc['loose']['weather_mmb']):.0f} million bbl, a 5% export swing {abs(sc['tight']['exports_mmb']):.0f}. Trade matters more than weather.",
        f"<b>The {'Canadian West Coast' if west else 'US Gulf'} route wins the export arb by ${r['margin']:.2f}/bbl.</b> "
        f"Prince Rupert propane nets <b>{money(r['b_spread'], True)}/bbl</b> over rail to Conway; US Gulf exports net "
        f"<b>{money(r['a_spread'], True)}/bbl</b> against Mont Belvieu after ${params['freight_usgc_japan_usd_t']:.0f}/t VLGC freight and "
        f"${params['panama_toll_usd_t'] + params['panama_auction_usd_t']:.0f}/t in Panama Canal tolls.",
        f"<b>Distance is the West Coast edge:</b> about {vd['prince_rupert_japan']['value']} days to Japan, against "
        f"{vd['usgc_japan_panama']['value']} from the US Gulf via Panama (voyage times are assumptions).",
    ]

    chart = HERE / "assets" / "inventory.png"
    inventory_chart(p, chart)

    from reportlab.pdfgen import canvas

    W, H = letter
    M = 0.5 * inch
    cv = canvas.Canvas(str(OUT), pagesize=letter)
    cv.setTitle("Pipe Dreams: NGL Desk Brief")
    cv.setAuthor("Syed Ifraz Ahsan")
    cv.setSubject("North American propane balance and export arb, public data")

    st = lambda size, color=FG, lead=None, bold=False: ParagraphStyle(  # noqa: E731
        "s", fontName="Helvetica-Bold" if bold else "Helvetica", fontSize=size, leading=lead or size * 1.3, textColor=colors.HexColor(color)
    )

    def para(text: str, style: ParagraphStyle, x: float, y_top: float, width: float) -> float:
        pr = Paragraph(text, style)
        _, h = pr.wrap(width, H)
        pr.drawOn(cv, x, y_top - h)
        return y_top - h

    # Header
    y = H - M
    cv.setFillColor(colors.HexColor(AMBER))
    cv.setFont("Helvetica-Bold", 8)
    cv.drawString(M, y - 8, "PIPE DREAMS  ·  NGL DESK")
    cv.setFillColor(colors.HexColor(MUTED))
    cv.drawRightString(W - M, y - 8, "Syed Ifraz Ahsan")
    y -= 14
    y = para("Pipe Dreams: NGL Desk Brief", st(20, FG, 24, True), M, y, W - 2 * M)
    sub = (
        f"EIA data to week ending {fdate(p['as_of'])} · Saudi CP {fmonth(L['cp_month'])} · Mont Belvieu {fdate(L['belvieu_date'])} · "
        f'Live, adjustable version: <link href="https://{LINK}" color="{AMBER}"><u>{LINK}</u></link>'
    )
    y = para(sub, st(8.5, MUTED), M, y - 2, W - 2 * M)
    cv.setStrokeColor(colors.HexColor(LINE))
    cv.setLineWidth(0.8)
    cv.line(M, y - 6, W - M, y - 6)
    y -= 12

    # Takeaways
    bstyle = ParagraphStyle("b", parent=st(9.4, FG, 12.4), leftIndent=10, bulletIndent=0)
    for b in bullets:
        pr = Paragraph(b, bstyle, bulletText="•")
        _, h = pr.wrap(W - 2 * M, H)
        pr.drawOn(cv, M, y - h)
        y -= h + 3.5
    y -= 4

    # Inventory chart card
    y = para(
        f"US propane stocks sit {abs(p['vs_5yr_avg_mmb']):.1f} million bbl {'above' if above else 'below'} the 5-year average; "
        f"the base case ends March at {eom['base']:.1f}",
        st(10.5, FG, 13, True), M, y, W - 2 * M,
    )
    y = para(f"Million barrels, weekly, by week of the April to March season · as of {fdate(p['as_of'])} · projection to {fdate(eom['date'])}", st(7.5, SUBTLE), M, y - 1, W - 2 * M)
    ch_w = W - 2 * M
    ch_h = ch_w * 2.3 / 7.3
    cv.drawImage(str(chart), M, y - ch_h - 2, ch_w, ch_h)
    y -= ch_h + 4
    y = para(
        f"Source: U.S. EIA Weekly Petroleum Status Report (WPRSTUS1 stocks; production, imports, exports, product supplied). Band: {p['band_seasons']} seasons. "
        f"Projection: 5-year seasonal flows plus today's deviation, fading weekly. Weather: NOAA degree days for propane-heating households, "
        f"{wx['b_kbd_per_hdd']:.1f} kb/d of demand per degree day (R² {wx['r2']:.2f}); Tight/Loose = coldest/mildest of the last 10 winters and exports ±5%. "
        f"Back-tested over 20 runs, mean end-of-March error {p['method_comparison']['anomaly']['mae_mmb']:.1f} million bbl.",
        st(6.8, SUBTLE, 8.6), M, y, W - 2 * M,
    )
    y -= 8

    # Bottom row: map (left) + arb table (right)
    col_gap = 0.22 * inch
    left_w = (W - 2 * M) * 0.56
    right_w = (W - 2 * M) - left_w - col_gap
    top = y
    yl = para(f"{'West Coast' if west else 'US Gulf'} route wins this month", st(10.5, FG, 13, True), M, top, left_w)
    yl = para(f"Export flows, routes coloured by the arb result · as of {fdate(L['belvieu_date'])}", st(7.5, SUBTLE), M, yl - 1, left_w)
    # Crop the capture to the route area (the live map frames extra space for its overlays)
    raw = plt.imread(HERE / "assets" / "map.png")
    h0, w0 = raw.shape[:2]
    crop = raw[int(h0 * 0.24) : int(h0 * 0.97), int(w0 * 0.15) : int(w0 * 0.99)]
    map_png = HERE / "assets" / "map_crop.png"
    plt.imsave(map_png, crop)
    img = Image(str(map_png))
    map_h = left_w * img.imageHeight / img.imageWidth
    cv.drawImage(str(map_png), M, yl - map_h - 2, left_w, map_h)
    cv.setStrokeColor(colors.HexColor(LINE))
    cv.rect(M, yl - map_h - 2, left_w, map_h, stroke=1, fill=0)
    yl -= map_h + 4
    yl = para(
        f"Green: Canadian West Coast routes; blue: US Gulf via Panama (dotted) and the Cape (dashed); grey: rail to Conway. The glowing route wins. "
        "Uniform line widths: no public route-level volumes. Source: Pipe Dreams; facilities from Port of Prince Rupert, Pembina, AltaGas, "
        "Phillips 66 public reports; some markers at the nearest town. Basemap © OpenStreetMap contributors © CARTO.",
        st(6.6, SUBTLE, 8.3), M, yl, left_w,
    )

    yl -= 5
    yl = para("<b>Limitations</b>", st(8, FG), M, yl, left_w)
    yl = para(
        "CP is an FOB contract price; delivered Japan can trade above it when Middle East supply is disrupted. Freight, fees and rail are "
        "assumptions, not live assessments. Two months of 2026 CP are unconfirmed. EIA weekly data is preliminary; CER data lags about two months. "
        "Public data only. Not investment advice.",
        st(6.8, MUTED, 8.6), M, yl - 1, left_w,
    )


    xr = M + left_w + col_gap
    yr = para(f"Arb netback, US$/bbl", st(10.5, FG, 13, True), xr, top, right_w)
    yr = para(f"Saudi CP {fmonth(L['cp_month'])} ${L['cp_usd_t']:.0f}/t · Mont Belvieu {L['belvieu_cpg']:.1f}¢/gal", st(7.5, SUBTLE), xr, yr - 1, right_w)
    asia = arbmod.t_to_bbl(L["cp_usd_t"] + params["asian_premium_usd_t"])
    belv = arbmod.cpg_to_bbl(L["belvieu_cpg"])
    rows = [
        ["", "US Gulf", "West Coast"],
        ["Asian price (CP)", money(asia), money(asia)],
        ["Terminal fee", money(-arbmod.cpg_to_bbl(params["us_terminal_fee_cpg"])), money(-arbmod.cpg_to_bbl(params["ca_terminal_fee_cpg"]))],
        ["Freight to Japan", money(-arbmod.t_to_bbl(params["freight_usgc_japan_usd_t"])), money(-arbmod.t_to_bbl(params["freight_prince_rupert_japan_usd_t"]))],
        ["Panama Canal toll + slot", money(-arbmod.t_to_bbl(params["panama_toll_usd_t"] + params["panama_auction_usd_t"])), "none"],
        ["Rail Edmonton to coast", "none", money(-params["rail_edmonton_coast_usd_bbl"])],
        ["Netback", money(r["a_netback"]), money(r["b_netback"])],
        ["   at", "Mont Belvieu", "Edmonton"],
        ["Home market", money(belv), money(r["b_domestic"])],
        ["   basis", "Belvieu spot", "Conway less rail"],
        ["Arb spread", money(r["a_spread"], True), money(r["b_spread"], True)],
    ]
    t = Table(rows, colWidths=[right_w * 0.42, right_w * 0.29, right_w * 0.29])
    win_col = 2 if west else 1
    t.setStyle(
        TableStyle(
            [
                ("FONT", (0, 0), (-1, -1), "Helvetica", 7.8),
                ("FONT", (0, 0), (-1, 0), "Helvetica-Bold", 7.5),
                ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor(FG)),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor(MUTED)),
                ("TEXTCOLOR", (0, 7), (-1, 7), colors.HexColor(SUBTLE)),
                ("TEXTCOLOR", (0, 9), (-1, 9), colors.HexColor(SUBTLE)),
                ("FONT", (0, 7), (-1, 7), "Helvetica", 6.8),
                ("FONT", (0, 9), (-1, 9), "Helvetica", 6.8),
                ("FONT", (0, 6), (-1, 6), "Helvetica-Bold", 7.8),
                ("FONT", (0, 10), (-1, 10), "Helvetica-Bold", 8.6),
                ("TEXTCOLOR", (1, 10), (1, 10), colors.HexColor("#c62828" if r["a_spread"] < 0 else "#15803d")),
                ("TEXTCOLOR", (2, 10), (2, 10), colors.HexColor("#c62828" if r["b_spread"] < 0 else "#15803d")),
                ("ALIGN", (1, 0), (-1, -1), "RIGHT"),
                ("LINEBELOW", (0, 0), (-1, 0), 0.6, colors.HexColor(LINE)),
                ("LINEABOVE", (0, 6), (-1, 6), 0.6, colors.HexColor(LINE)),
                ("LINEABOVE", (0, 10), (-1, 10), 0.8, colors.HexColor(FG)),
                ("BACKGROUND", (win_col, 0), (win_col, -1), colors.HexColor("#fdf3e3")),
                ("TOPPADDING", (0, 0), (-1, -1), 2.2),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2.2),
                ("LEFTPADDING", (0, 0), (-1, -1), 3),
                ("RIGHTPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    _, th = t.wrap(right_w, H)
    t.drawOn(cv, xr, yr - th - 3)
    yr -= th + 7
    yr = para(
        f"<b>{'West Coast' if west else 'US Gulf'} wins by ${r['margin']:.2f}/bbl</b> ({arbmod.bbl_to_cpg(r['margin']):.1f}¢/gal). "
        "Shaded column = winning route. Positive spread = arb open against the barrel's home market.",
        st(7.4, FG, 9.4), xr, yr, right_w,
    )
    yr -= 5
    yr = para("<b>Method</b>", st(8, FG), xr, yr, right_w)
    yr = para(
        "Netback = Asian price − terminal fee − ocean freight (− Panama tolls for the Gulf; − rail to the coast for Canada). Asian price = Saudi Aramco propane CP, "
        "a public proxy for the Far East Index. Mont Belvieu from EIA; Conway = Belvieu − 9.3¢/gal. 1 t = 12.4 bbl; ¢/gal × 0.42 = $/bbl. "
        "Freight, terminal fees and rail are labelled assumptions from public reporting (OPIS and Baltic via RBN, AltaGas, Hedge Solutions). "
        "Canadian exports: CER Commodity Statistics.",
        st(6.8, MUTED, 8.6), xr, yr - 1, right_w,
    )
    bottom = min(yl, yr)
    if bottom < M - 4:
        raise SystemExit(f"Layout overflows the page by {M - bottom:.0f} pt (left {yl:.0f}, right {yr:.0f}, margin {M:.0f})")
    cv.setFillColor(colors.HexColor(SUBTLE))
    cv.setFont("Helvetica", 6.8)
    cv.drawString(M, M - 14, f"Built {fdate(d['meta']['built_at'])} from public data: U.S. EIA, Canada Energy Regulator, Saudi Aramco CP announcements.")
    cv.drawRightString(W - M, M - 14, LINK)
    cv.showPage()
    cv.save()
    print(f"wrote {OUT} (bottom margin used to {bottom:.0f} pt)")
    for b in bullets:
        print(" -", Paragraph(b, bstyle).getPlainText())


if __name__ == "__main__":
    main()

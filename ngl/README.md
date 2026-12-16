# Pipe Dreams: NGL desk

The NGL desk answers: *where is the North American propane balance heading this winter, and which export route to Asia pays more right now, the US Gulf or the Canadian West Coast?*

Site: `https://syedline.github.io/pipe-dreams/ngl` (also `…/pipe-dreams/#ngl`). Tabs: Map, Arb, Balance, Exports, Method.

## How it is built

- Python scripts in `ngl/scripts/` fetch public data and write JSON to `public/ngl-data/`. The static site only reads JSON.
- `build_ngl.py` runs every source. If one fails, its last good JSON stays in place, `meta.json` records the failure, and the script exits non-zero so the GitHub Action fails loudly.
- Hand-maintained inputs live in `ngl/content/`: `assumptions.json` (freight, fees, rail, scenario %), `saudi_cp.csv`, `freight_usgc_japan.csv`, `nodes.json`, `drivers.md`, `desk_note.md`. `desk_note_DRAFT.md` is a draft and is never published.
- `ngl/raw/` keeps the latest CER Excel downloads, dated, so a parse can be re-run offline.

### Run it

```sh
python3 -m venv ngl/.venv && ngl/.venv/bin/pip install requests pandas xlrd
cd ngl/scripts && ../.venv/bin/python build_ngl.py     # needs EIA_API_KEY in env or .env.local
```

The weekly GitHub Action (`.github/workflows/ngl-refresh.yml`) runs the same build on Wednesdays after the EIA release, commits changed JSON and redeploys.

## Sources

| Data | Source | Notes |
|---|---|---|
| US propane/propylene stocks, production, imports, exports, product supplied | EIA API v2, Weekly Petroleum Status Report | Series verified from the API facet listing: `WPRSTUS1` (stocks excl. propylene at terminal; the spec's `W_EPLLPZ_SAE_NUS_MBBL` stopped in Apr 2020), `WPRSTP21`, `WPRSTP31`, `WPRTP_NUS_2`, `WPRIM_NUS-Z00_2`, `W_EPLLPZ_EEX_NUS-Z00_MBBLD`, `WPRUP_NUS_2` |
| Mont Belvieu propane spot | EIA spot prices, `EER_EPLLPA_PF4_Y44MB_DPG` | $/gal, stored as ¢/gal; monthly averages built in `eia_prices.py` |
| Canadian propane exports by mode and destination | CER Commodity Statistics (NGL reports 178 and 179, Propane) | The app has no stable file URL; `cer_exports.py` submits the same form a browser does and parses the Excel. m³ converted at 6.2898 bbl/m³ |
| Saudi Aramco propane CP | Public announcements as reported (Argaam, Argus and others) | `saudi_cp.csv`, one source per month. Jun and Jul 2026 are PENDING: reports conflict |
| VLGC freight USGC to Japan | OPIS and Baltic via RBN Energy and Alupetra; Clarksons 2025 average via Splash247 | `freight_usgc_japan.csv`; gaps interpolated and flagged |
| Heating degree days | NOAA CPC daily degree days weighted by households heating with bottled/tank LP gas (`BottledTankLPGas.Heating.txt`, CONUS) | Summed to EIA weeks; normal = 10-year average; drives the weather scenarios |
| Canadian gas and propane production | Statistics Canada 25-10-0086-01 (marketable gas) and 25-10-0036-01 (propane from gas plants) | Monthly, WDS API, no key; BC propane is not published |
| Panama Canal costs | GoShips (normal laden toll ~$455k), Panama Canal Authority auctions via Maritime Executive / OPIS | The Houston to Chiba freight benchmark is treated as quoted before tolls |
| LPG balances: US, China, Japan, Korea, India | JODI Oil World Database, secondary products CSV (LPG, kb/d) | Domestic supply = refinery output + receipts from gas plants; stock change and other = residual. Qatar, UAE, Iran, Russia do not report; Saudi reports refinery LPG only |
| LPG imports by origin (Japan, Korea, India) | UN Comtrade public preview API, HS 271112 + 271113, monthly | Mirror trade: sellers measured from buyers' customs. Tonnes at 12.4 bbl/t propane, 10.8 butanes. China's monthly detail is not in the free data. Japan has coded Canadian cargoes as US since Jun 2025, so Canada's own export records (reporter 124, flow X) are used for Canada and that volume is moved out of the buyer's US line |
| Terminal fees, rail, Conway spread | OPIS, RBN Energy, AltaGas RIPET presentation (GPAC 2019), Hedge Solutions | Illustrative assumptions with basis and date in `assumptions.json` |

No Argus, OPIS, Platts or Baltic paid data is used directly; only figures those firms published or that others reported publicly.

## Projection method

Season = April to March, indexed by week. Each week until 31 March:

`stocks(t+1) = stocks(t) + 7 × (production + imports − exports − product supplied)`

Each future flow = its 5-year average for that season week + today's deviation from normal (last 4 weeks vs the 5-year average for the same 4 weeks), fading by 20% a week.

Weather: weekly product supplied regressed on NOAA degree days for propane-heating households (Oct to Mar, last 5 winters, 2-week averages, linear trend): about 3.2 kb/d per extra weekly degree day, R² 0.58. Tight / Loose = the coldest / mildest rest-of-winter of the last 10 (+5% / −7% degree days) and exports ±5%. At end of March, weather moves stocks about −3 / +5 MMbbl and exports about ∓10: trade matters more than weather. Told the actual weather in hindsight, the back-test error only falls from 7.4 to 7.1 MMbbl.

Back-test (5 winters × 4 start dates, early Nov/Dec/Jan/Feb, data available at the time):

| Method | Mean abs. error, end of March |
|---|---|
| Published: seasonal flows + fading anomaly | 7.4 MMbbl |
| Naive: start stocks + 5-year average draw | 7.5 MMbbl |
| Spec first draft: last 4 weeks × seasonal ratio | 12.4 MMbbl |

From early December in the last three winters: 2023/24 +9.0, 2024/25 +8.9, 2025/26 −17.5 MMbbl. The 2025/26 miss was demand but not weather: product supplied ran ~177 kb/d below its 5-year pattern with near-normal degree days, while production and exports both ran ~400 kb/d above theirs. The regression's trend term (about −63 kb/d a year) says winter demand is sliding.

## Checks done (Dec 2026)

1. **Latest stocks vs the EIA website.** `build_ngl.py` gives 100.439 million bbl for the week ending 4 Dec 2026. EIA's weekly stocks table (pet_stoc_wstk_dcu_nus_w) shows *Propane/Propylene (Excl. Propylene at Terminal)* = 100,439 thousand bbl for 12/04/26. Match.
2. **5-year band, by hand, season week 35 (early December).** Stocks in that week: 2021/22 73,272; 2022/23 89,678; 2023/24 95,925; 2024/25 93,053; 2025/26 101,770 kb. Min 73.27, max 101.77, average 453,698 / 5 = 90.74 MMbbl. `propane_projection.json` band for week 35: 73.27 / 101.77 / 90.74. Match. Latest 100.44 − 90.74 = +9.70 MMbbl above average.
3. **One arb, by hand** (defaults on 14 Dec 2026: CP Dec 2026 $730/t, Mont Belvieu 96.4 ¢/gal on 8 Dec).
   - Asian price: 730 / 12.4 = **$58.87/bbl**
   - Route A (US Gulf): terminal 10 ¢/gal × 0.42 = $4.20; freight 311 / 12.4 = $25.08; Panama toll 10.3 / 12.4 = $0.83 (slot premium 0); netback 58.87 − 4.20 − 25.08 − 0.83 = **$28.76**. Mont Belvieu 96.4 × 0.42 = $40.49. Spread 28.76 − 40.49 = **−$11.73/bbl**.
   - Route B (West Coast): freight 125 / 12.4 = $10.08; terminal 15 × 0.42 = $6.30; rail $4.75; netback 58.87 − 10.08 − 6.30 − 4.75 = **$37.74**. Conway 40.49 − 9.3 × 0.42 = 40.49 − 3.91 = $36.58; less rail to Conway $7.50 = $29.08. Spread 37.74 − 29.08 = **+$8.66/bbl**.
   - West Coast wins by 8.66 − (−11.73) = **$20.39/bbl** (48.5 ¢/gal). The site shows the same figures.
4. Site served locally: both desks open, `#crude` and `#ngl` deep links land on the right desk, no console errors, phone width (390 × 844) checked.
5. Crude desk unchanged apart from the Crude | NGL toggle and the two-desk subtitle.
6. No API key in any committed file (checked with a search for the key value and for `api_key=`).
7. No em dashes in site text.

## Conversions

1 bbl = 42 US gal (¢/gal × 0.42 = $/bbl). Propane: 1 metric tonne ≈ 12.4 bbl. One shared module each side: `ngl/scripts/arb.py` and `src/ngl/data.ts`.

## Limitations

- Saudi CP is an FOB contract price used as a public proxy for the Far East Index; delivered Japan can trade well above it when Middle East supply is disrupted (use the delivered premium input).
- Freight, terminal fees and rail are illustrative assumptions from public reporting. The arb history uses dated public freight but holds fees and rail constant.
- CER monthly data lags about two months. EIA weekly data is preliminary.
- Map routes are schematic and use uniform widths (no public route-level volumes); some facility markers sit at the nearest town.

## One-page brief

`ngl/brief/make_brief.py` builds `Syed_Ahsan_NGL_Desk_Brief.pdf` from the current `public/ngl-data/` JSON (matplotlib chart, reportlab layout, site light-theme colours). The map image comes from the live site via `capture_map.mjs` (Playwright, light theme, overlays hidden). Re-run both after each data refresh:

```sh
node ngl/brief/capture_map.mjs http://localhost:4173/pipe-dreams/ngl ngl/brief/assets/map.png   # with `npx vite preview` running
cd ngl/brief && ../.venv/bin/python make_brief.py
```

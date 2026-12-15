# Build Spec: NGL / LPG Tab for Pipe Dreams

## 0. Context (read first)

- Repo: the existing Pipe Dreams project (local folder `hardisty-egress`), published on GitHub Pages at `syedline.github.io/pipe-dreams`.
- Today the site answers one question for crude: where should a WCS barrel at Hardisty go, and what is it worth. It ranks egress routes by netback using filed tolls, quality differentials and freight.
- Goal: add a second desk, **NGL / LPG**, so the site has two tabs: **Crude** (existing) and **NGL** (new). The NGL tab answers: *Where is the North American propane balance heading this winter, and which export route to Asia pays more right now, US Gulf or Canadian West Coast?*
- Audience: commodity traders and hiring managers (Phillips 66 NGL trading, Calgary). It should read like the material an analyst brings to a weekly balance meeting: clear, sourced, assumptions visible.
- Owner: Syed Ahsan. Every number must come from a public source or a clearly labelled assumption. **No proprietary, employer or paywalled data.**

## 1. Ground rules

1. **Inspect before building.** Read the repo structure, framework, styling, data flow and deploy setup. Match the existing stack and visual style. Do not introduce a new framework unless the current setup makes tabs impossible.
2. **Do not break the Crude tab.** Work on a new branch `feature/ngl-tab`. The crude view must look and behave the same after the change.
3. **Static site.** GitHub Pages serves static files, so all data is fetched and processed by Python scripts into JSON committed to the repo. The browser only reads JSON.
4. **No secrets in client code.** The EIA API key lives in a local `.env` (gitignored) and as a GitHub Actions secret `EIA_API_KEY`.
5. **No fake data shown as real.** If a series cannot be sourced, show the section with a clear "data pending" state, or use a manually entered table with its source cited. Never invent historical values.
6. **Copy style:** plain, direct sentences. No em dashes anywhere in site text. No hype words.
7. **Every chart has:** a title that states the takeaway, units, an "as of" date, and a source line.

## 2. Site structure

- Top-level tab bar: `Crude | NGL`.
- Hash routing so tabs are linkable: `#crude` (default) and `#ngl`. Loading `/pipe-dreams/#ngl` must open the NGL tab directly.
- Keep the shared header and footer. Update the site subtitle to cover both desks, e.g. "Western Canadian egress and export netbacks: crude and NGL".
- Mobile friendly. Tabs stay usable on a phone.

## 3. NGL tab layout (top to bottom)

### 3.1 Desk note (top of tab)
- 3 to 5 bullet "takeaways" loaded from `ngl/content/desk_note.md`, which Syed writes and edits by hand.
- Show "Last updated: <date>" from the data build.
- If the file is empty, show nothing rather than placeholder text. Claude may draft a suggested note into `ngl/content/desk_note_DRAFT.md` for Syed to review, but must not publish the draft.

### 3.1b NGL flow map (mirror the crude map)
Reuse the same map library, base map style and interaction pattern as the existing Crude tab map so both tabs feel like one product.

**Nodes (verify every name, owner and coordinate from public sources before plotting; do not guess):**
- Supply: Montney gas processing area (NE BC / NW Alberta), Fort Saskatchewan / Redwater fractionation hub near Edmonton.
- Canadian export terminals: Ridley Island Propane Export Terminal (RIPET, Prince Rupert), Prince Rupert Terminal on Watson Island, Ferndale terminal (Washington State).
- US hubs: Conway (Kansas), Mont Belvieu (Texas), Sarnia (Ontario) as the eastern Canadian hub.
- Phillips 66 assets: Sweeny Hub (fractionation) and Freeport LPG Export Terminal (Texas).
- Asian demand points: Japan (Tokyo Bay / Chiba), South Korea, China.

**Flows (lines/arcs):**
- Rail: Edmonton hub to the West Coast terminals; Edmonton hub to Conway / US Midwest.
- Marine: Prince Rupert to Japan/Korea; Ferndale to Asia; US Gulf (Freeport / Houston area) to Japan via the Panama Canal, with an alternate dashed route via the Cape of Good Hope.
- Line width scaled to volumes where public data exists (CER Canadian exports by mode, EIA US exports). Where volumes are not available, use a uniform width and say so in the legend.

**Interaction (tie the map to the arb calculator):**
- Colour each export route by the current arb result: the winning route highlighted, the losing route muted.
- Clicking a route opens a small panel with its netback breakdown ($/bbl and ¢/gal): Asian price, freight, terminal fee, rail, netback, and the spread versus the domestic alternative.
- Clicking a node shows a one-line description and its source link.
- Voyage times shown on marine routes come from `assumptions.json` and are labelled as assumptions.

**Takeaway title example:** "Canadian West Coast propane reaches Japan in about a third of the Gulf Coast voyage time; this month the West Coast route nets $X/bbl more."

### 3.2 US propane inventories vs 5-year range (headline chart)
- Weekly US propane/propylene ending stocks for the current season, plotted against the prior 5-year min/max band and 5-year average, by week of year.
- Overlay a **projection to the end of March** with three scenarios: Base, Tight, Loose (method in section 5).
- Takeaway title example: "US propane stocks are X million bbl above the 5-year average heading into peak winter draws."
- Optional toggle: US total vs PADD 2 (Midwest) vs PADD 3 (Gulf Coast), if the data is clean.

### 3.3 US weekly balance table
- Rows: production (gas plants + refineries), imports (note Canada is the main source), exports, product supplied (demand proxy), stock change.
- Columns: latest week, 4-week average, same 4 weeks last year, change y/y.
- Units: thousand barrels per day (kb/d). Stocks in million barrels.

### 3.4 Canadian propane exports by mode (monthly)
- Stacked bars: rail, pipeline, truck, marine.
- Second view: share going to the US vs overseas (Asia).
- Takeaway title example: "Marine exports to Asia are X% of Canadian propane exports, up from Y% a year ago."

### 3.5 Export arbitrage: Gulf vs West Coast
An interactive netback calculator plus a monthly history chart.

**Route A: US Gulf Coast to Japan**
Netback at Mont Belvieu = Asian delivered price − terminal fee − freight (USGC to Japan) → compare with the Mont Belvieu spot price. Positive spread = arb open.

**Route B: Canadian West Coast to Japan**
Netback at Edmonton = Asian delivered price − freight (Prince Rupert to Japan) − terminal fee − rail (Edmonton to coast) → compare with the domestic alternative: the Conway netback back to Edmonton (Conway price − rail Edmonton to Conway).

**Inputs (sliders or number fields with defaults):**
- Asian price ($/tonne): default = latest Saudi Aramco propane Contract Price (CP) from the manual table.
- Freight USGC to Japan ($/tonne), Freight Prince Rupert to Japan ($/tonne).
- US terminal fee, Canadian terminal fee ($/tonne or ¢/gal).
- Rail Edmonton to coast, Rail Edmonton to Conway ($/bbl).
- All freight, fee and rail defaults live in `ngl/content/assumptions.json`. Label them on screen as **"Illustrative assumption, adjust"**. Syed sets the default values; leave clearly marked placeholders if not provided.

**Outputs:**
- Netback for each route in $/bbl and ¢/gal.
- Which route wins and by how much.
- History chart: monthly arb spread for each route using the CP history and Mont Belvieu monthly averages, with freight/fee assumptions held constant (state this on the chart).

**Conversions (put in one shared module and display in methodology):**
- 1 bbl = 42 US gal. ¢/gal × 0.42 = $/bbl.
- Propane: 1 metric tonne ≈ 12.4 bbl (state the factor used).

### 3.6 Drivers to watch
Short static list from `ngl/content/drivers.md`: weather (heating degree days), crop drying, Panama Canal restrictions, Asian petchem (PDH) demand, trade policy and tariffs on US LPG, fractionator and export terminal outages, Canadian gas production. Syed edits this file.

### 3.7 Methodology and sources (collapsible)
- How the projection works, the arb formula, conversion factors, and the full source list with links and retrieval dates.
- Limitations: Asian price uses Saudi CP as a public proxy for the Far East Index; freight and fees are assumptions; Canadian monthly data lags.

## 4. Data sources and pipeline

Create `ngl/scripts/` with one script per source, plus `build_ngl.py` that runs them all and writes JSON to `ngl/data/`. Use `requests` and `pandas`. Each JSON includes `source`, `source_url`, `retrieved_at`, `units`.

| Data | Source | Notes |
|---|---|---|
| US weekly propane/propylene stocks, production, imports, exports, product supplied | EIA API v2, Weekly Petroleum Status Report (route under `petroleum/sum/sndw` and stocks under `petroleum/stoc/wstk`; product code for propane/propylene is expected to be `EPLLPZ`) | **Verify series IDs by browsing the EIA API**, do not guess. Need about 6 years of history for the 5-year band. Free API key from eia.gov. |
| Mont Belvieu propane spot price | EIA spot prices, route `petroleum/pri/spt` (expected series `EER_EPLLPA_PF4_Y44MB_DPG`) | Daily ¢/gal (EIA reports in $/gal; convert). Verify the ID. Build monthly averages. |
| Canadian propane exports by mode, destination and export price | Canada Energy Regulator (CER), Commodity Statistics, NGL: Propane and Butanes export summaries | Find the downloadable CSV/Excel on the CER commodity statistics page. If there is no stable URL, download manually, save to `ngl/raw/` with the retrieval date, and have the script parse the local file. |
| Canadian NGL supply and disposition (optional, phase 2) | Statistics Canada NGL supply/disposition tables | Optional. Skip if it slows the build. |
| Saudi Aramco propane CP (monthly, $/tonne) | Public monthly announcements reported by news outlets | Manual table `ngl/content/saudi_cp.csv` with columns `month, propane_cp_usd_t, source_url`. Syed fills or verifies it. Do not scrape paywalled sites. |
| Conway propane price | Only if a free source exists | If none, Route B domestic alternative uses Mont Belvieu as the US benchmark with a labelled Conway-vs-Belvieu assumption in `assumptions.json`. |

**Do not use:** Argus, OPIS, Platts or Baltic paid data; any employer data.

**Automation:** add a GitHub Action `ngl-refresh.yml` that runs `build_ngl.py` weekly on Wednesday after the EIA weekly release (schedule around 20:00 UTC), commits updated JSON if it changed, and fails loudly (no silent empty data) if a source call errors. Keep the last good JSON if a fetch fails.

## 5. Projection method (keep it simple and explainable)

For each future week until March 31:

`stocks(t+1) = stocks(t) + production + imports − exports − product_supplied`

- Each future weekly flow = the last 4-week average, scaled by a seasonal factor: the 5-year average of that flow for the target week of year divided by the 5-year average for the current 4-week window.
- Scenarios:
  - **Base:** as above.
  - **Tight:** exports +10%, product supplied +10% (cold winter).
  - **Loose:** exports −10%, product supplied −10% (mild winter).
- Scenario percentages live in `assumptions.json` so they can be changed.
- Show end-of-March stocks for each scenario vs the 5-year average end-of-March level, as a small table under the chart.
- Back-test: run the method from the same start week in each of the last 3 winters and report the end-of-March error in the methodology section. Honest error bands build credibility.

## 6. Files to create

```
ngl/
  scripts/
    eia_propane.py
    eia_prices.py
    cer_exports.py
    arb.py              # shared arb + conversion functions
    projection.py
    build_ngl.py
  data/                 # generated JSON (committed)
  raw/                  # manually downloaded source files with dates
  content/
    desk_note.md
    desk_note_DRAFT.md  # Claude draft, not published
    drivers.md
    assumptions.json
    saudi_cp.csv
  README.md             # how to run, sources, method
.github/workflows/ngl-refresh.yml
```
Plus the front-end changes for the tab, charts and calculator, in whatever structure the existing site uses.

## 7. Testing and acceptance

Before calling it done, Claude Code must:
1. Run `build_ngl.py` locally and show the latest-week US propane stocks figure, then check it matches the EIA website for that week.
2. Check the 5-year band math for one sample week by hand.
3. Check one arb calculation by hand in the README (show the arithmetic).
4. Serve the site locally, open both tabs, confirm `#crude` and `#ngl` deep links work, confirm no console errors, and check a phone-width view.
5. Confirm the Crude tab is unchanged.
6. Confirm no API key is in any committed file.
7. Search the site text for em dashes and remove them.

**Acceptance checklist**
- [ ] Tabs work, deep link `#ngl` works
- [ ] NGL flow map matches the crude map style, nodes verified, routes coloured by live arb result, click-through netback panels
- [ ] Inventory chart with 5-year band and 3-scenario projection
- [ ] Weekly balance table
- [ ] Canadian exports by mode chart
- [ ] Arb calculator with editable, labelled assumptions and history chart
- [ ] Desk note, drivers, methodology and sources sections
- [ ] Every chart has a takeaway title, units, as-of date and source
- [ ] Weekly GitHub Action refresh working
- [ ] README updated

## 8. Phasing (if time is short)

- **Phase 1 (must have before applying):** tab structure, NGL flow map tied to the arb, inventory chart + projection, balance table, arb calculator with CP proxy, methodology.
- **Phase 2:** Canadian exports by mode, arb history chart, automation.
- **Phase 3 (nice to have):** PADD toggle, StatCan supply/disposition, butane module tied to winter gasoline blending.

## 9. What Syed provides

- EIA API key (free).
- Default freight, terminal fee and rail assumptions for `assumptions.json`.
- Saudi CP values with sources for the last 24 months, or approval for Claude to collect them from public news reports with links.
- The final desk note text.

Project: Pipe Dreams — a Hardisty egress netback monitor.
Question it answers: "Where should a WCS barrel at Hardisty go this month, and what is it worth?"

TECH
- React + Vite + Tailwind, static site deployed to GitHub Pages (repo: pipe-dreams, user: SyedLine).
- Dark mode by default, polished and modern.
- Map: MapLibre with free basemap tiles. Hardisty at the centre.

SCOPE (keep it simple)
- One crude: WCS. One month view. Everything netbacked to Hardisty in US$/bbl.
- Seven lanes:
  1. Enbridge Mainline -> Chicago
  2. Enbridge Mainline -> US Gulf Coast
  3. Keystone -> Steele City -> Cushing / US Gulf Coast (tagged "mostly contracted": little spot capacity)
  4. Express -> Casper -> Rockies refiners / Wood River, IL (one destination price: Wood River)
  5. TMX -> Westridge -> US West Coast (tanker)
  6. TMX -> Westridge -> Asia (tanker; show distances to Japan, Korea, China, Taiwan)
  7. Rail -> US Gulf Coast (one all-in cost, default ~US$15–20/bbl, editable)
- Netback = destination price − pipeline toll − freight ± quality adjustment.

INTERACTION
- Each lane drawn as a line from Hardisty. Best lane glows.
- Hover a lane: small preview card (destinations + best netback).
- Click a lane: frosted, semi-transparent side panel, map visible behind.
  Lists each destination option with its own freight slider and live netback; best option highlighted.
- Phones: tap = hover behaviour.
- Global sliders: WTI, WCS diff, tanker freight, rail cost.
- Breakeven marker: when pipes are full, the WCS diff tends to widen toward rail cost. Show this.
- Utilization chart: pipe throughput vs capacity — "How close is egress to tight?"

DATA (public only, no employer data)
- CER pipeline throughput & capacity (open data CSV).
- CER-filed tolls for Mainline and TMX.
- EIA prices (free API) for WTI and destination benchmarks.
- Alberta government WTI–WCS differential.
- CrudeMonitor for WCS quality reference.
- Store a snapshot in data.json; show source and as-of date for every number.

AUTOMATION
- GitHub Action that refreshes data.json every 3 days and redeploys.
- If a source fails, keep the last good values and show the stale date.

FOOTER
- Sources with links, as-of dates, "Public data only. Not investment advice." Built by Syed Ifraz Ahsan, link to LinkedIn.

Work step by step: scaffold and deploy a placeholder first, then the map, then the data, then the panels. Check with me before big decisions.

## Decisions (agreed 2026-11-14)
- Basemap: CARTO Dark Matter GL style (no API key; attribution shown).
- Destination price = public benchmark (WTI for Chicago/USGC, EIA ANS for USWC, Brent for Asia) + editable heavy-sour quality diff; defaults sourced and labelled as assumptions.
- Tolls: entered by hand from CER tariff filings with link + effective date; the refresh Action never changes them. UI marks a toll stale if its as-of date is more than 6 months old.
- Deploy: GitHub Actions Pages deployment (`base: '/pipe-dreams/'`).
- EIA key lives in repo secret `EIA_API_KEY`.
- Local Node 22 LTS lives in `~/.local/node` (no Homebrew on this Mac).
- Data: `npm run refresh` rewrites the auto sections of `public/data.json` (EIA WTI/Brent/ANS, Alberta WTI–WCS diff, Bank of Canada USD/CAD, CrudeMonitor WCS quality, CER throughput). `tolls` and `assumptions` are hand-maintained and never touched by the script.
- Brent and ANS are applied as same-month spreads to WTI (ANS first-purchase prices lag ~2 months), so the WTI slider moves every benchmark.
- Mainline utilization = ex-Gretna throughput (all products) vs available capacity; TMX = system committed + uncommitted vs available capacity.
- Tolls used (all hand-entered in `public/data.json` → `tolls`, with filing + effective date): Enbridge Mainline IJT Hardisty→Chicago (dual currency); Enbridge FSP IJT CER No. 12 uncommitted heavy Hardisty→USGC; South Bow Keystone IJT CER No. 84 / FERC 7.44.0 uncommitted heavy Hardisty→Cushing and →Houston (tolls differ per destination); Express/Platte joint *term* rate CER 209 / FERC 167.34.0 heavy Hardisty→Wood River (Express is largely contracted; its joint tariff only lists term rates); TMX Interim Tariff uncommitted heavy Edmonton→Westridge (+ assumed Hardisty→Edmonton feeder).
- Lanes are schematic routes in `src/lanes.ts`; a lane may carry a `tag` caveat chip (Keystone: "Mostly contracted"). Tolls can vary per destination (`destToll` in `src/netback.ts`).
- WCS quality shows API gravity, density (kg/m³) and sulphur, latest sample and 5-yr average, from CrudeMonitor.
- WCS differential is **local-only**: the Alberta API returns 403 to GitHub runners, so CI skips it (keeps last value; stale once >2 months old). Refresh it from the Mac with `npm run refresh`, then commit `public/data.json`. Don't try to evade the block (header spoofing etc.). Automated on the Mac: launchd job `com.syedline.pipe-dreams-refresh` (~/Library/LaunchAgents) runs `scripts/wcs-refresh.sh` daily 09:15 in a separate clone (~/.local/share/pipe-dreams-refresh), pushing only when the WCS diff changes; log in ~/Library/Logs/pipe-dreams-refresh.log.

## Redesign (Nov 2026) — multi-tab app
- Tabs: Map, Netbacks, Rankings, Egress, Method; tab lives in the URL PATH (/pipe-dreams/netbacks …; Map is the root). `scripts/spa-pages.mjs` (run by `npm run build`) copies index.html to <tab>.html + 404.html so GitHub Pages serves clean URLs with a 200; old #tab links are rewritten. Inputs drawer (left; bottom sheet on phones) is shared by all tabs.
- Look: neutral greys + ONE accent (blue, `--accent`), Inter (self-hosted via @fontsource-variable/inter), tabular numbers (`.num`). Green/red (`--up`/`--down`) only for ▲▼ deltas, always with the arrow. Tokens live in `src/index.css`.
- Theme: light/dark toggle in the top bar, remembered in localStorage (`pd-theme`), defaults to system; `index.html` applies it before paint. Map swaps CARTO Positron/Dark Matter.
- Map: lanes grey by default; only the best lane (accent + glow) and the hovered/selected lane (foreground colour) stand out; city labels only for the active lane; nm distances only in the panel.
- TMX originates at Edmonton: lanes are drawn from Edmonton with a dotted Hardisty→Edmonton `transfer` leg; its cost is an editable assumption (`transferCost`).
- Presets (`src/presets.ts`): Today, Pipes full (2023: WTI 77.58, Brent +4.91, diff 18.66, TMX offline), TMX outage (TMX offline, diff → rail breakeven), Wide diff (28.18). Lanes can be toggled offline.
- Every number is hover-explained (`data-tip`, `Money`/`tipFor` in `src/components/ui.tsx`).
- Footer: "All rights reserved & all wrongs reversed… feedback is welcome"; "feedback is welcome" opens an in-app form that POSTs to the author's Formspree form (`FEEDBACK_ENDPOINT` in `src/components/Feedback.tsx`), which emails them. Favicon: see terminal notes below.
- Tabs: Netbacks = per-destination cards with shared-scale waterfalls; Rankings = FLIP-animated leaderboard with ▲▼ vs Today; Egress = throughput vs capacity per pipe + rail-breakeven gauge; Method = plain-English explainer, live worked example, assumptions, sources.

## Terminal restyle (Nov 2026) — supersedes the colour notes above
- Accent is AMBER (brand, headers, controls, best badges); near-black dark background. JetBrains Mono for all numbers (`.num`).
- Every lane has its own colour (`color: {dark, light}` in `src/lanes.ts`, validated categorical palette; rail is neutral grey), always visible on the map and in lists; the best lane gets a soft glow in its own colour. Confusable pairs are kept geographically apart.
- Green/red (`--up`/`--down`, `Delta` in `src/components/ui.tsx`) for every gain/loss: vs Hardisty, rank moves, deltas vs Today — always with ▲▼ or a sign.
- Map frames North America by default; it zooms out to the Pacific only when TMX → Asia is selected. Map lane board is sorted by netback with ▲▼ rank moves and a vs-Hardisty column; phones use short lane names.
- Brent − WTI uses the recent DAILY spread (`spreads.brentWti` in data.json: month-to-date average once ≥5 trading days, else last full month). Oct 2026's monthly +$21.86 was a real but stale outlier in EIA data.
- Dark mode is the default for first-time visitors (choice still remembered). Light mode uses black, not amber, as the accent.
- Tagline under the wordmark: "Where a Hardisty WCS barrel earns the best netback" (phones: "Best netback for a Hardisty barrel").
- Fonts: Inter for the UI, JetBrains Mono for numbers (`.num`). (An all-mono IBM Plex look was tried and reverted: Inter is easier on the eyes.) Favicon: white "PD" monogram on black (clean, no outline), `public/pd-icon.svg` — renamed from favicon.svg to bust browser favicon caches; rename again (e.g. pd-icon-2.svg) if it ever changes.
- Sources are NAMED with as-of dates but NOT linked anywhere in the UI (author's choice, to discourage replication); no link to the GitHub repo either. Only the LinkedIn credit is a link. (`sourceUrl` stays in data.json for maintenance.)
- Quality adjustments are editable in the Inputs drawer, one slider per market (Gulf Coast, Cushing, Midwest, West Coast, Asia); overrides live in `Inputs.qualityAdj`. Defaults are the author's estimates, not sourced prices.
- Map polish: lanes are smoothed with a Catmull-Rom spline (`smooth` in `src/geo.ts`, passes through every waypoint), destination dots are always visible (labels still only for the active lane), Hardisty has a ring marker, and a line-style legend sits on the map.
- Egress gauge: "Rail breakeven" label sits above the track, "Pipe parity" below, so they can't overlap on phones.
- Outlook tab (`/pipe-dreams/outlook`): proposed egress projects from `projects` in data.json (HAND-CURATED: stage, capacity, target, milestones, source, as-of; flagged stale after 6 months). Stages: proposed → commercial → regulatory → sanctioned → construction → in-service (or postponed). New builds with a `route` draw as ghost lines when "Proposed" is toggled on the Map tab; expansions show which lane they sit on.
- News: the refresh Action collects headlines per project from Bing News RSS (`keywords` to search, `match` regex to filter titles; last 120 days, max 24) into `news` in data.json. Google News RSS returns 429 to scripts; don't spoof headers. Headlines are shown without links (author's no-links rule).
- Project status as of 2026-11-16: MLO1 +150 kb/d sanctioned (2027); MLO2 +250 postponed; TMX optimization +300 (DRA early 2027 / mainline late 2028, pre-FID); South Bow Prairie Connector +450 (commitments secured, FID mid-2027); Pacific Link 1 Mb/d (national-interest listing Oct 2026, 2032–34, court challenges Nov 2026).
- Demand tab (`/pipe-dreams/demand`; renamed from Markets, `/markets` links forward via `RENAMED` in `src/hooks.ts` and a legacy page in `scripts/spa-pages.mjs`; component is still `MarketsTab.tsx`): one card per PADD (2 Midwest, 3 Gulf Coast, 4 Rockies, 5 West Coast) with lanes serving it, refining + coking capacity, Canadian share of crude imports, top-5 refineries, and the live best netback into that PADD. Refining data = `markets.refining` in data.json, hand-built from EIA Refinery Capacity Report 2026 (refcap26.xlsx, as of Jan 1 2026; refresh each June; crude = "TOTAL OPERABLE CAPACITY" per calendar day, coking = delayed + fluid coking "Current Year" per STREAM day only — the file also has calendar-day rows for the same units, never sum both). Imports by PADD from Canada vs total = `prices.imports` (EIA impcp series MCRIPP{n}CA2 / MCRIPP{n}2), refreshed by the Action.
- Map toggles: Proposed (ghost lines), PADDs (`public/padds.geojson`, US states tagged by PADD, from a public-domain Census-derived GeoJSON), Refineries (top-5 per PADD, sized by crude capacity, amber ring = has a coker; locations approximate).
- Markets lists COKING refineries only (top 5 by crude capacity among those with delayed/fluid coking), with a note saying so. China card (`markets.asia`): coking refineries reported buying TMX crude, ZPC Zhoushan and Sinopec Maoming (sourced, approximate coker sizes); Zhenhai and Yulong noted as TMX buyers with unconfirmed cokers. Asia refinery coords are stored on the west world copy (lon − 360) so they sit next to the Asia tanker lanes.
- EIA refining data is an annual report: not flagged stale by the 6-month rule (no `manual` flag); the China data is hand-curated news and IS flagged.
- Refinery operators show LOGOS (author's call: illustrative, non-commercial use). Files in `public/logos/`, mapped by ticker in `src/operators.ts`: XOM, MPC, CVX, PSX (also WRB), PBF, MOT, CHS from Wikimedia Commons; BP, SNP, DINO (HF Sinclair), FHR (Koch logo) from Wikipedia; PARR from parpacific.com. Only Rongsheng (RS) has no logo and keeps a ticker badge. Shown on white tiles in Demand tables and rasterised above refinery dots on the map (`addLogo` in MapView). Downloaded SVGs were checked for scripts/external refs.
- Map shows a "Coking refineries only" key whenever the Refineries toggle is on.
- Rail is drawn as a railroad track (grey line + `lanes-rail-ties` cross-tie layer), so it can't be confused with dashed proposed (ghost) lines.
- Map layer toggles (Proposed, PADDs, Refineries) live in App via `useMapLayers` (src/hooks.ts), so they survive tab switches, and are remembered in localStorage (`pd-map-layers`).
- The WTI–WCS differential is DISPLAYED the market way, as WCS vs WTI (negative, e.g. −$16.94): drawer slider runs −40 → 0, Egress gauge runs −30 → 0, preset text quotes negatives. Internally `Inputs.wcsDiff` and data.json stay positive (WTI − WCS); only the UI negates.
- Phone layout (≤767px): Inputs button lives in the top bar (no floating button); map lane board collapses to the #1 row with Show/Hide; legend + layer toggles sit behind a 'Layers' button; lane detail panel max ~52% height with map re-framed above it; compact one-line 'Best' strip and one-line footer; Outlook stats in a 3-up row; tab strip fades at the right edge to hint it scrolls. Check phone screenshots (390×844) after UI changes — the PDF portfolio QR sends people to the site on their phones.

## Freight & market realism (Dec 2026)
- Tanker freight = `tankerFixed` + `tankerRate` × nm/1000 (both sliders in the drawer). Defaults in `assumptions.tanker` (HAND-MAINTAINED, sourced + dated): fitted to Commodity Scope Aframax 80kt assessments of 19 Oct 2026 (Vancouver→China $181.25/t ≈ $26.7/bbl, →USWC $68.40/t ≈ $10.1/bbl; ≈6.8 bbl/t WCS) → fixed $5.25 + $4.10/1,000 nm. `tanker.normal` = 2024–25 Argus levels (China $5.13, USWC $2.39) → $1.60 + $0.70. Refresh these by hand when new public assessments appear (fit two points: China 5,207 nm, LA 1,173 nm).
- Gulf Coast quality adj (houston, port-arthur, houston-keystone) default −$23 = record WCS Houston discount, late Oct 2026 (freight-driven); each carries `normal: -4.5`. Other markets' quality adj remain author estimates.
- "Normal freight" preset = today's prices + `tanker.normal` + Gulf Coast `normal` (`normalFreight()` in netback.ts); Pipes full (2023) also uses normal freight. `matchPreset` compares qualityAdj records.
- Rail default $17.26 = PFL Railcar Report (Nov 2026 unit train; manifest $18.19).
- Brent − WTI is DATED Brent vs WTI Cushing daily spot (EIA RBRTE − RWTC); it can run several $ above futures-based quotes (e.g. Dec 1–8 2026: +$13.55 vs RBN futures ~+$8.6). Verified against raw EIA daily data.
- Slider ranges: tanker rate 0.25–8 /1,000 nm, fixed 0–10, per-destination freight 0–40, quality adj −35 → +5.

## NGL desk (Dec 2026) — built for the P66 NGL Market Research Advisor I application (closes 2027-01-03)
- Spec: `Pipe_Dreams_NGL_Tab_Build_Spec.md`. Crude | NGL toggle in the top bar; NGL tabs at flat URLs `/ngl`, `/ngl-arb`, `/ngl-balance`, `/ngl-exports`, `/ngl-method` (flat because a folder and page with the same name confuse GitHub Pages). `#ngl` / `#crude` deep links work (HASH_ALIAS in hooks.ts). Last tab per desk is remembered for the toggle.
- Data pipeline is PYTHON (the role asks for Python): `ngl/scripts/*.py` → `public/ngl-data/*.json` (served). venv at `ngl/.venv` (gitignored); deps in `ngl/requirements.txt`. Run `cd ngl/scripts && ../.venv/bin/python build_ngl.py`. Weekly Action `ngl-refresh.yml` (Wed 20:00 UTC) fails loudly if a source fails but keeps last good JSON; shares the `data-commit` concurrency group with the crude refresh.
- EIA series verified from the API facet listing: stocks `WPRSTUS1` (the spec's W_EPLLPZ_SAE_NUS_MBBL ended Apr 2020), PADD 2/3 `WPRSTP21/31`, flows `WPRTP_NUS_2`, `WPRIM_NUS-Z00_2`, `W_EPLLPZ_EEX_NUS-Z00_MBBLD`, `WPRUP_NUS_2`; Mont Belvieu `EER_EPLLPA_PF4_Y44MB_DPG`.
- CER exports: the Commodity Statistics app (ASP.NET) has no file URL; `cer_exports.py` posts the same form a browser does (NGL → report 178 by mode / 179 by destination → Propane → Excel, then GET ViewReport.aspx). Honest UA, no spoofing. Latest .xls kept in `ngl/raw/`.
- Projection = 5-yr seasonal flows + today's anomaly fading 0.8/week (back-test MAE 7.4 MMbbl vs 12.4 for the spec's ratio method and 7.5 naive). 2025/26 miss was a demand (mild winter) miss, NOT tariffs — don't claim causes without checking the flows.
- Arb: Route A (Gulf) netback at Mont Belvieu vs Belvieu; Route B (Prince Rupert) netback at Edmonton vs Conway (Belvieu + diff) less rail. Formula mirrored in `ngl/scripts/arb.py` and `src/ngl/data.ts`. History uses dated public freight (`freight_usgc_japan.csv`), fees/rail held constant. Saudi CP in `ngl/content/saudi_cp.csv`, one public source per month; Jun/Jul 2026 PENDING (sources conflict) — never fill by guess.
- Desk note: `ngl/content/desk_note.md` (Syed writes; empty = nothing shown). `desk_note_DRAFT.md` is Claude's draft and is never published.
- Drivers tab (`/ngl-drivers`, `src/ngl/DriversTab.tsx`, data `drivers.json` from `drivers.py`): weather (NOAA CPC HDD weighted by propane-heating households, `noaa_hdd.py`), crop drying (PADD 2 stocks Sep to Nov vs prior 5 harvests; stocks are only consistent with drying demand, not proof), Middle East (Saudi CP minus Mont Belvieu $/t + dated facts), Panama (toll + slot auction, now arb inputs `panama_toll_usd_t` / `panama_auction_usd_t`; freight benchmark treated as before tolls), Canadian gas (StatCan, `statcan_gas.py`; WDS rejects latestN >= 96). Facts are hand-curated in `ngl/content/drivers_facts.json` with source + date.
- Projection scenarios are now weather + exports: Tight/Loose = coldest/mildest rest-of-winter of the last 10 (via regression, ~3.2 kb/d per HDD) and exports ±5%; decomposition shown (weather ±3 to 5 MMbbl, exports ±10). 2025/26 back-test miss was NOT weather (HDD near normal) — demand trend.
- NGL map matches the crude map: every route keeps its group colour (West Coast green, Gulf blue, domestic rail grey), winner glows, crude widths/dashes; Pacific legs are great circles; the Panama leg runs through the canal and hugs the Central American coast before the great circle (otherwise it crosses land).
- One-page brief: `ngl/brief/make_brief.py` (+ `capture_map.mjs`) → `Syed_Ahsan_NGL_Desk_Brief.pdf`; regenerate after data refreshes.
- NGL text rule: no em dashes in site text (spec), plain sentences. Sources named with dates, not linked (same rule as crude). Map nodes at verified town/port coordinates, flagged approximate where the facility point isn't published.
- World tab (`/ngl-world`, `src/ngl/WorldTab.tsx`, data `global_lpg.json` from `global_lpg.py`): Asia 4 (China, Japan, Korea, India) LPG balances from JODI (secondary CSV, LPG, KBD; domestic = REFGROUT + RECEIPTS; other = residual) and sellers measured MIRROR-style from buyers' customs (UN Comtrade public preview API, HS 271112 + 271113, imports by origin; Japan + India monthly, Korea with gaps, China not in the free monthly data). Qatar/UAE/Iran/Russia report nothing to JODI; Saudi reports refinery LPG only (exports = 0), so never use JODI for Middle East supply. Comtrade World rows can have netWgt empty with kg in altQty: totals are summed from partner rows. Preview API: 1 period per call, rate-limited (429) — calls spaced/retried; raw rows cached in `ngl/raw/comtrade/`, filtered JODI rows in `ngl/raw/jodi/`.
- Canada in the World tab: Japan's customs (Comtrade) show NO Canadian propane from Jun 2025 and every tonne under the US, but Canada's own export records (Comtrade reporter 124, flow X, cached as `CAX_yyyymm.json`) show cargoes to Japan every month (92–368 kt). `reassign_canada()` moves Canada's reported volume out of a buyer's US line when the buyer records no Canada (flagged `canada_reassigned_kbd`). Never claim Canadian cargoes to Japan stopped. The World tab also shows Canada's exports by destination (US, China, Japan, Korea).

/** NGL desk data: JSON written by ngl/scripts/build_ngl.py into public/ngl-data/. */
import type { Sourced } from '../data'

export interface Obs {
  period: string
  value: number
}
export interface Weekly {
  source: string
  source_url: string
  retrieved_at: string
  as_of: string
  series: Record<'stocks' | 'stocks_padd2' | 'stocks_padd3' | 'production' | 'imports' | 'exports' | 'product_supplied', { id: string; units: string; data: Obs[] }>
}
export interface Prices {
  source: string
  as_of: string
  retrieved_at: string
  daily: Obs[]
  monthly: { month: string; value: number; days: number }[]
}
export interface Projection {
  as_of: string
  season: string
  season_start: string
  band_seasons: string
  latest_mmb: number
  vs_5yr_avg_mmb: number
  band: { week: number; min: number; max: number; avg: number }[]
  current: { week: number; date: string; value: number }[]
  projection: Record<'base' | 'tight' | 'loose', { week: number; date: string; value: number }[]>
  scenarios: {
    base: { label: string }
    tight: { label: string; hdd_ratio: number; exports_pct: number; weather_mmb: number; exports_mmb: number }
    loose: { label: string; hdd_ratio: number; exports_pct: number; weather_mmb: number; exports_mmb: number }
  }
  weather: {
    b_kbd_per_hdd: number
    trend_kbd_per_year: number
    r2: number
    n: number
    seasons: string
    normal_seasons: string
    season_to_date: { from: string | null; to: string | null; hdd: number; normal: number; pct_vs_normal: number | null }
    rest_of_winter_normal_hdd: number
    weekly: { week: number; date: string; hdd: number; normal: number }[]
    normal_rest: { week: number; normal: number }[]
    winters: { season: string; ratio: number }[]
  }
  end_of_march: { date: string; five_year_avg_mmb: number | null; base: number; tight: number; loose: number }
  anomaly_decay: number
  backtest: { season: string; start: string; start_stocks_mmb: number; projected_mmb: number; actual_mmb: number; error_mmb: number }[]
  backtest_mean_abs_error_mmb: number | null
  method_comparison: Record<'anomaly' | 'ratio' | 'naive' | 'hindsight_weather', { label: string; runs: number; mae_mmb: number; bias_mmb: number }>
  retrieved_at: string
}
export interface Exports {
  source: string
  retrieved_at: string
  as_of: string
  by_mode: { month: string; rail: number; pipeline: number; truck: number; marine: number; total: number }[]
  destination_columns: string[]
  by_destination: ({ month: string } & Record<string, number>)[]
}
export interface ArbParams {
  asian_premium_usd_t: number
  freight_usgc_japan_usd_t: number
  panama_toll_usd_t: number
  panama_auction_usd_t: number
  freight_prince_rupert_japan_usd_t: number
  us_terminal_fee_cpg: number
  ca_terminal_fee_cpg: number
  rail_edmonton_coast_usd_bbl: number
  rail_edmonton_conway_usd_bbl: number
  conway_vs_belvieu_cpg: number
}
export type ArbKey = keyof ArbParams
export interface Assumption {
  value: number
  label: string
  source?: string
  source_url?: string
  as_of?: string
}
export interface ArbFile {
  retrieved_at: string
  conversions: { gal_per_bbl: number; bbl_per_tonne_propane: number; label: string }
  cp: { month: string; cp: number | null; source_url: string; note: string }[]
  latest: { cp_month: string; cp_usd_t: number; belvieu_date: string; belvieu_cpg: number }
  history: { month: string; cp_usd_t: number | null; belvieu_cpg?: number; freight_usgc_usd_t?: number; freight_interpolated?: boolean; a_spread?: number; b_spread?: number; winner?: Winner; pending?: boolean }[]
  history_note: string
}
export interface NglNode {
  id: string
  kind: 'supply' | 'hub' | 'export' | 'p66' | 'demand'
  name: string
  owner: string
  lon: number
  lat: number
  approx: boolean
  desc: string
  source: string
  source_url: string
}
export interface Content {
  desk_note: string
  drivers: string
  assumptions: {
    projection: { anomaly_decay: number; tight: { exports_pct: number; product_supplied_pct: number; label: string }; loose: { exports_pct: number; product_supplied_pct: number; label: string } }
    conversions: { gal_per_bbl: number; bbl_per_tonne_propane: number; label: string }
    arb: Record<ArbKey, Assumption>
    voyage_days: Record<'prince_rupert_japan' | 'ferndale_japan' | 'usgc_japan_panama' | 'usgc_japan_cape', { value: number; source: string }> & { label: string }
  }
  nodes: NglNode[]
}
export interface Meta {
  built_at: string
  sources: Record<string, { ok: boolean; updated_at: string | null; error?: string }>
}
export interface Fact {
  date?: string
  text: string
  source: string
}
export interface Drivers {
  retrieved_at: string
  crop_drying: {
    harvest: { season: string; start: string; end: string; change_mmb: number }[]
    prior_avg_change_mmb: number | null
    band: { week: number; min: number; max: number; avg: number }[]
    current: { week: number; date: string; value: number }[]
    season_start: string
    source: string
  }
  mideast: { monthly: { month: string; cp_usd_t?: number; belvieu_usd_t?: number; premium_usd_t: number | null }[]; source: string }
  canada: {
    gas_last: { month: string; bcfd: number; yoy_pct: number | null }
    propane_last: { month: string; kbd: number; yoy_pct: number | null }
    gas: { month: string; bcfd: number }[]
    propane: { month: string; canada_kbd: number; alberta_kbd: number }[]
    source: string
  }
  facts: { mideast: Fact[]; panama: Fact[]; other: Fact[] }
}
export interface BuyerRow {
  month: string
  demand: number
  domestic: number
  refinery: number
  gas_plants: number
  imports: number
  exports: number
  other: number
}
export type Bal = Pick<BuyerRow, 'demand' | 'domestic' | 'imports' | 'exports' | 'other'>
export interface OriginRow {
  month: string
  total_kbd: number
  by_origin_kbd: Record<string, number>
  /** Canada's reported shipments moved out of the buyer's US line (buyer recorded no Canada) */
  canada_reassigned_kbd?: number
}
export interface GlobalLpg {
  retrieved_at: string
  source: string
  countries: Record<string, { name: string; latest: string | null; rows: BuyerRow[] }>
  asia: { month: string; countries: string[]; lagging: Record<string, string | null>; now: Bal; year_ago: Bal | null; year_ago_month: string } | null
  latest: Record<string, { now: BuyerRow; year_ago: BuyerRow | null }>
  us_exports_12m_kbd: number | null
  us_exports_prior12_kbd: number | null
  imports_by_origin: Record<string, { name: string; rows: OriginRow[] }>
  origin_shares: Record<string, { last12: Record<string, number>; prior12: Record<string, number> | null; last12_from: string; last12_to: string }>
  mideast: string[]
  canada_exports?: {
    rows: ({ month: string } & Record<string, number | string>)[]
    last12: Record<string, number>
    prior12: Record<string, number>
    last12_from: string | null
    last12_to: string | null
    source: string
  }
  sellers: {
    window: [string, string]
    prior_window: [string, string]
    months_reported: Record<string, { last12: number; prior12: number }>
    included: string[]
    rows: { origin: string; group: string; last12: number; prior12: number; by_buyer: Record<string, number> }[]
  }
  coverage: { jodi_missing: string[]; jodi_partial: Record<string, string>; comtrade_monthly: Record<string, string | null>; comtrade_note: string | null }
}
export interface NglData {
  weekly: Weekly
  prices: Prices
  projection: Projection
  exports: Exports
  arb: ArbFile
  content: Content
  meta: Meta
  drivers: Drivers
  /** Optional: the World tab says so if this file is missing */
  global: GlobalLpg | null
}

const BASE = `${import.meta.env.BASE_URL}ngl-data/`
async function get<T>(f: string): Promise<T> {
  const r = await fetch(BASE + f, { cache: 'no-cache' })
  if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`)
  return r.json()
}
export async function loadNgl(): Promise<NglData> {
  const [weekly, prices, projection, exports, arb, content, meta, drivers] = await Promise.all([
    get<Weekly>('propane_weekly.json'),
    get<Prices>('propane_prices.json'),
    get<Projection>('propane_projection.json'),
    get<Exports>('canada_exports.json'),
    get<ArbFile>('arb.json'),
    get<Content>('content.json'),
    get<Meta>('meta.json'),
    get<Drivers>('drivers.json'),
  ])
  const global = await get<GlobalLpg>('global_lpg.json').catch(() => null)
  return { weekly, prices, projection, exports, arb, content, meta, drivers, global }
}

// ── Conversions (one place; mirrored in ngl/scripts/arb.py) ──────────────────
export const GAL_PER_BBL = 42
export const BBL_PER_T = 12.4
export const cpgToBbl = (cpg: number) => (cpg * GAL_PER_BBL) / 100 // c/gal x 0.42 = $/bbl
export const bblToCpg = (usdBbl: number) => (usdBbl * 100) / GAL_PER_BBL
export const tToBbl = (usdT: number) => usdT / BBL_PER_T

// ── Arb (mirrors ngl/scripts/arb.py) ─────────────────────────────────────────
export type Winner = 'west_coast' | 'gulf'
export interface ArbInputs extends ArbParams {
  cp_usd_t: number
  belvieu_cpg: number
}
export interface Leg {
  label: string
  usdBbl: number
  note?: string
}
export interface RouteResult {
  legs: Leg[]
  netback: number
  domesticLabel: string
  domesticLegs: Leg[]
  domestic: number
  spread: number
}
export interface ArbResult {
  asia: number
  gulf: RouteResult
  west: RouteResult
  winner: Winner
  margin: number
}

export function computeArb(i: ArbInputs): ArbResult {
  const asia = tToBbl(i.cp_usd_t + i.asian_premium_usd_t)
  const belvieu = cpgToBbl(i.belvieu_cpg)
  const gulfLegs: Leg[] = [
    { label: 'Asian price (CP + premium)', usdBbl: asia },
    { label: 'US Gulf terminal fee', usdBbl: -cpgToBbl(i.us_terminal_fee_cpg) },
    { label: 'Freight USGC to Japan', usdBbl: -tToBbl(i.freight_usgc_japan_usd_t) },
    { label: 'Panama Canal toll + slot', usdBbl: -tToBbl(i.panama_toll_usd_t + i.panama_auction_usd_t) },
  ]
  const westLegs: Leg[] = [
    { label: 'Asian price (CP + premium)', usdBbl: asia },
    { label: 'Freight Prince Rupert to Japan', usdBbl: -tToBbl(i.freight_prince_rupert_japan_usd_t) },
    { label: 'Canadian terminal fee', usdBbl: -cpgToBbl(i.ca_terminal_fee_cpg) },
    { label: 'Rail Edmonton to coast', usdBbl: -i.rail_edmonton_coast_usd_bbl },
  ]
  const sum = (l: Leg[]) => l.reduce((a, x) => a + x.usdBbl, 0)
  const gulfNet = sum(gulfLegs)
  const westNet = sum(westLegs)
  const conway = belvieu + cpgToBbl(i.conway_vs_belvieu_cpg)
  const westDomestic = conway - i.rail_edmonton_conway_usd_bbl
  const gulf: RouteResult = {
    legs: gulfLegs,
    netback: gulfNet,
    domesticLabel: 'Mont Belvieu spot',
    domesticLegs: [{ label: 'Mont Belvieu spot (EIA)', usdBbl: belvieu }],
    domestic: belvieu,
    spread: gulfNet - belvieu,
  }
  const west: RouteResult = {
    legs: westLegs,
    netback: westNet,
    domesticLabel: 'Conway less rail from Edmonton',
    domesticLegs: [
      { label: 'Mont Belvieu spot (EIA)', usdBbl: belvieu },
      { label: 'Conway vs Mont Belvieu', usdBbl: cpgToBbl(i.conway_vs_belvieu_cpg) },
      { label: 'Rail Edmonton to Conway', usdBbl: -i.rail_edmonton_conway_usd_bbl },
    ],
    domestic: westDomestic,
    spread: westNet - westDomestic,
  }
  const winner: Winner = west.spread > gulf.spread ? 'west_coast' : 'gulf'
  return { asia, gulf, west, winner, margin: Math.abs(west.spread - gulf.spread) }
}

export function defaultArbInputs(d: NglData): ArbInputs {
  const a = d.content.assumptions.arb
  const p = Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v.value])) as unknown as ArbParams
  return { ...p, cp_usd_t: d.arb.latest.cp_usd_t, belvieu_cpg: d.arb.latest.belvieu_cpg }
}

// ── Formatting ───────────────────────────────────────────────────────────────
export const bbl = (n: number, dp = 2) => `${n < 0 ? '−' : ''}$${Math.abs(n).toFixed(dp)}`
export const sbbl = (n: number, dp = 2) => `${n >= 0 ? '+' : '−'}$${Math.abs(n).toFixed(dp)}`
export const cpg = (usdBbl: number, dp = 1) => `${usdBbl < 0 ? '−' : ''}${Math.abs(bblToCpg(usdBbl)).toFixed(dp)}¢`
export const mmb = (n: number, dp = 1) => `${n.toFixed(dp)} MMbbl`
export const kbd = (n: number, dp = 0) => `${Math.round(n * 10 ** dp) / 10 ** dp} kb/d`
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function fmtDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return d ? `${d} ${MONTHS[m - 1]} ${y}` : `${MONTHS[m - 1]} ${y}`
}
export const fmtMonth = (ym: string) => {
  const [y, m] = ym.split('-').map(Number)
  return `${MONTHS[m - 1]} ${y}`
}

/** A Sourced object for tooltips (shared hover helper `tipFor`). */
export const src = (label: string, source: string, asOf = ''): Sourced => ({ label, source, asOf, sourceUrl: '' })
export const ASSUME = 'Illustrative assumption, adjust'

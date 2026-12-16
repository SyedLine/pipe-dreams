import { useState, type ReactNode } from 'react'
import { header } from '../components/ui'
import type { Theme } from '../hooks'
import { ChartCard, Legend, LineChart, StackedBars, Swatch } from './charts'
import { fmtMonth, type Bal, type GlobalLpg, type NglData } from './data'
import { PAL } from './palette'

const BUYERS = ['CN', 'JP', 'KR', 'IN'] as const
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const mi = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1
const miLabel = (i: number) => `${MON[i % 12]} ${String(Math.floor(i / 12)).slice(2)}`
const miMonth = (i: number) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`
const k0 = (n: number) => (Math.round(n) || 0).toLocaleString()
const signed = (n: number, dp = 0) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(dp)}`
const pctChg = (a: number, b: number) => (b ? ((a / b - 1) * 100) : 0)
const shortMonth = (ym: string) => `${MON[Number(ym.slice(5, 7)) - 1]} ${ym.slice(2, 4)}`

function Stat({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="rounded-md bg-sunken px-3 py-2">
      <div className="text-[11px] uppercase tracking-wide text-subtle">{label}</div>
      <div className="num mt-0.5 text-[17px] font-semibold text-fg">{value}</div>
      {note && <div className="text-[11.5px] text-muted">{note}</div>}
    </div>
  )
}

function Chg({ a, b, unit = '' }: { a: number; b: number; unit?: string }) {
  const d = a - b
  return (
    <span className={`num ${d >= 0 ? 'text-up' : 'text-down'}`}>
      {d >= 0 ? '▲' : '▼'} {signed(d)}
      {unit}
    </span>
  )
}

const COLS: { key: keyof Bal; label: string }[] = [
  { key: 'demand', label: 'Demand' },
  { key: 'domestic', label: 'Domestic supply' },
  { key: 'imports', label: 'Imports' },
  { key: 'exports', label: 'Exports' },
  { key: 'other', label: 'Stocks, other' },
]

function BalanceTable({ g }: { g: GlobalLpg }) {
  const a = g.asia!
  const row = (label: ReactNode, month: string, now: Bal, ly: Bal | null | undefined, strong = false) => (
    <tr key={month + String(label)} className={strong ? 'border-t border-line-strong font-semibold' : ''}>
      <td className="py-1.5 pr-2 text-fg">{label}</td>
      <td className="num whitespace-nowrap py-1.5 pl-3 text-left text-subtle">{shortMonth(month)}</td>
      {COLS.map((c) => (
        <td key={c.key} className={`num whitespace-nowrap py-1.5 pl-3 text-right ${c.key === 'imports' ? 'text-fg' : 'text-muted'}`}>
          {k0(now[c.key])}
        </td>
      ))}
      <td className="num whitespace-nowrap py-1.5 pl-3 text-right text-muted">{((now.imports / now.demand) * 100).toFixed(0)}%</td>
      <td className="whitespace-nowrap py-1.5 pl-3 text-right">{ly ? <Chg a={now.imports} b={ly.imports} /> : <span className="text-subtle">n/a</span>}</td>
    </tr>
  )
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-[12.5px]">
        <thead>
          <tr className="border-b border-line text-[11px] uppercase tracking-wide text-subtle">
            <th className="py-1.5 text-left font-medium">kb/d</th>
            <th className="py-1.5 pl-3 text-left font-medium">Month</th>
            {COLS.map((c) => (
              <th key={c.key} className={`py-1.5 pl-3 text-right font-medium ${c.key === 'imports' ? 'text-fg' : ''}`}>
                {c.label}
              </th>
            ))}
            <th className="py-1.5 pl-3 text-right font-medium">Imports / demand</th>
            <th className="py-1.5 pl-3 text-right font-medium">Imports y/y</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {BUYERS.filter((b) => g.latest[b]).map((b) => row(g.countries[b].name, g.latest[b].now.month, g.latest[b].now, g.latest[b].year_ago))}
          {row(`Asia total (${a.countries.map((c) => g.countries[c].name).join(', ')})`, a.month, a.now, a.year_ago, true)}
        </tbody>
      </table>
    </div>
  )
}

export default function WorldTab({ d, theme }: { d: NglData; theme: Theme }) {
  const c = PAL[theme]
  const g = d.global
  const [buyer, setBuyer] = useState<'JP' | 'KR' | 'IN'>('JP')
  if (!g || !g.asia) {
    return <div className="grid h-full place-items-center p-6 text-center text-sm text-subtle">World LPG data is not available yet.</div>
  }
  const a = g.asia
  const names = (cs: string[]) => {
    const n = cs.map((x) => g.countries[x].name)
    return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : (n[0] ?? '')
  }
  const lagging = Object.entries(a.lagging)
  const GROUPS = [
    { key: 'US', label: 'United States', color: c.blue },
    { key: 'Canada', label: 'Canada', color: c.green },
    { key: 'Middle East', label: 'Middle East', color: c.orange },
    { key: 'Russia', label: 'Russia', color: c.gold },
    { key: 'Other', label: 'Other', color: c.muted },
  ]
  const groupOf = (o: string) => (g.mideast.includes(o) ? 'Middle East' : ['US', 'Canada', 'Russia'].includes(o) ? o : 'Other')
  const groupColor = (grp: string) => GROUPS.find((x) => x.key === grp)!.color

  // Sellers into Japan + Korea + India
  const s = g.sellers
  const sTot = s.rows.reduce((t, r) => t + r.last12, 0)
  const sTotPrior = s.rows.reduce((t, r) => t + r.prior12, 0)
  const grpSum = (grp: string, k: 'last12' | 'prior12') => s.rows.filter((r) => r.group === grp).reduce((t, r) => t + r[k], 0)
  const usShare = (grpSum('US', 'last12') / sTot) * 100
  const usSharePrior = (grpSum('US', 'prior12') / sTotPrior) * 100
  const meNow = grpSum('Middle East', 'last12')
  const mePrior = grpSum('Middle East', 'prior12')
  const ru = s.rows.find((r) => r.origin === 'Russia')
  const reassignedRows = g.imports_by_origin.JP.rows.slice(-12)
  const reassigned = reassignedRows.reduce((t, r) => t + (r.canada_reassigned_kbd ?? 0), 0) / (reassignedRows.length || 1)
  const cx = g.canada_exports
  const CX_KEYS = [
    { key: 'US', label: 'United States', color: c.blue },
    { key: 'China', label: 'China', color: c.orange },
    { key: 'Japan', label: 'Japan', color: c.green },
    { key: 'Korea', label: 'Korea', color: c.gold },
    { key: 'Other', label: 'Other', color: c.muted },
  ]
  const cxRows = (cx?.rows ?? []).map((r) => {
    const v: Record<string, number> = {}
    for (const [k, x] of Object.entries(r)) if (k !== 'month') v[CX_KEYS.some((q) => q.key === k) ? k : 'Other'] = (v[CX_KEYS.some((q) => q.key === k) ? k : 'Other'] ?? 0) + Number(x)
    return { x: r.month, values: v }
  })
  const cxAsia = (o?: Record<string, number>) => (o ? ['China', 'Japan', 'Korea', 'India'].reduce((t, k) => t + (o[k] ?? 0), 0) : 0)
  const cxTot = (o?: Record<string, number>) => (o ? Object.values(o).reduce((t, x) => t + x, 0) : 0)

  // Buyer line charts share one x axis
  const allMonths = BUYERS.flatMap((b) => g.countries[b].rows.map((r) => mi(r.month)))
  const xDom: [number, number] = [Math.max(Math.min(...allMonths), Math.max(...allMonths) - 35), Math.max(...allMonths)]
  const xTicks = Array.from({ length: xDom[1] - xDom[0] + 1 }, (_, i) => xDom[0] + i)
    .filter((i) => i % 6 === 0)
    .map((i) => ({ x: i, label: miLabel(i) }))
  const lineColors = { demand: c.orange, domestic: c.green, imports: c.blue }

  // Origins of the selected buyer's imports, monthly
  const eff = g.imports_by_origin[buyer]?.rows.length >= 6 ? buyer : 'JP'
  const ob = g.imports_by_origin[eff]
  const obRows = ob.rows.slice(-24).map((r) => {
    const v: Record<string, number> = {}
    for (const [o, x] of Object.entries(r.by_origin_kbd)) v[groupOf(o)] = (v[groupOf(o)] ?? 0) + x
    return { x: r.month, values: v }
  })
  const sh = g.origin_shares[eff]

  const asiaImp = a.now.imports
  const asiaImpLy = a.year_ago?.imports
  const importShare = (a.now.imports / a.now.demand) * 100
  const sellersIn = names(s.included)
  const originBuyers = (['JP', 'KR', 'IN'] as const).filter((b) => g.imports_by_origin[b]?.rows.length >= 6)
  const cn = g.latest.CN

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 md:px-6">
        <header>
          <h1 className={header}>World LPG balance</h1>
          <p className="mt-1 max-w-2xl text-[13px] text-muted">
            Where US propane competes. The four big Asian buyers (China, Japan, Korea, India), what they need beyond their own output, and who fills the gap:
            the US, the Middle East (Qatar, Saudi Arabia, the UAE, Kuwait) and Russia.
          </p>
        </header>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label={`Asian imports, ${shortMonth(a.month)}`}
            value={`${k0(asiaImp)} kb/d`}
            note={asiaImpLy != null ? <>{names(a.countries)}: {signed(pctChg(asiaImp, asiaImpLy))}% on a year earlier</> : names(a.countries)}
          />
          <Stat
            label={`China imports, ${shortMonth(cn.now.month)}`}
            value={`${k0(cn.now.imports)} kb/d`}
            note={cn.year_ago ? `${signed(pctChg(cn.now.imports, cn.year_ago.imports))}% y/y, ${((cn.now.imports / cn.now.demand) * 100).toFixed(0)}% of demand` : undefined}
          />
          <Stat
            label="US LPG exports, last 12 mo"
            value={g.us_exports_12m_kbd != null ? `${k0(g.us_exports_12m_kbd)} kb/d` : 'n/a'}
            note={g.us_exports_prior12_kbd != null && g.us_exports_12m_kbd != null ? `${signed(pctChg(g.us_exports_12m_kbd, g.us_exports_prior12_kbd))}% vs prior 12 months` : undefined}
          />
          <Stat label={`US share of ${sellersIn}'s imports`} value={`${usShare.toFixed(0)}%`} note={`last 12 months, vs ${usSharePrior.toFixed(0)}% the year before`} />
        </div>

        <ChartCard
          title={
            <>
              Asian balance: imports cover {importShare.toFixed(0)}% of {names(a.countries)}&rsquo;s demand
              {asiaImpLy != null && (
                <>
                  , and the call on seaborne LPG is {asiaImp >= asiaImpLy ? 'up' : 'down'} {k0(Math.abs(asiaImp - asiaImpLy))} kb/d on a year ago
                </>
              )}
              .
            </>
          }
          units="Thousand barrels per day; each country at its latest reported month, total at the latest month the current reporters share"
          asOf={fmtMonth(a.month)}
          source={`JODI Oil World Database, secondary products, LPG (each country's own submission). Domestic supply = refinery output + receipts from gas plants; stocks, other = demand − (domestic + imports − exports).${lagging.length ? ` ${lagging.map(([c, m]) => `${g.countries[c].name} has reported only to ${m ? fmtMonth(m) : 'n/a'}, so it is left out of the total`).join('; ')}.` : ''}`}
        >
          <BalanceTable g={g} />
        </ChartCard>

        <div className="grid gap-5 md:grid-cols-2">
          {BUYERS.map((b) => {
            const cc = g.countries[b]
            const last = cc.rows.at(-1)!
            return (
              <ChartCard
                key={b}
                title={
                  <>
                    {cc.name}: imports {k0(last.imports)} kb/d, {((last.imports / last.demand) * 100).toFixed(0)}% of demand
                  </>
                }
                units="kb/d, monthly"
                asOf={fmtMonth(last.month)}
                source="JODI Oil World Database"
              >
                <LineChart
                  series={(['demand', 'domestic', 'imports'] as const).map((k) => ({
                    key: k,
                    label: k === 'domestic' ? 'Domestic supply' : k[0].toUpperCase() + k.slice(1),
                    color: lineColors[k],
                    width: k === 'imports' ? 2.5 : 1.75,
                    points: cc.rows.filter((r) => mi(r.month) >= xDom[0]).map((r) => [mi(r.month), r[k]] as [number, number]),
                  }))}
                  xDomain={xDom}
                  xTicks={xTicks}
                  xLabel={(i) => fmtMonth(miMonth(i))}
                  yFormat={(n) => k0(n)}
                  yUnit="kb/d"
                  zero
                  height={200}
                />
              </ChartCard>
            )
          })}
        </div>
        <div className="-mt-2">
          <Legend
            items={[
              { label: 'Demand', color: lineColors.demand },
              { label: 'Domestic supply (refineries + gas plants)', color: lineColors.domestic },
              { label: 'Imports', color: lineColors.imports },
            ]}
          />
        </div>

        <ChartCard
          title={
            <>
              Who supplies {ob.name}: the US {sh ? <>shipped {sh.last12.US.toFixed(0)}% of its LPG imports from {shortMonth(sh.last12_from)} to {shortMonth(sh.last12_to)}{sh.prior12 && <> (vs {sh.prior12.US.toFixed(0)}% the year before)</>}</> : 'share'}, the Middle East {sh ? `${sh.last12['Middle East'].toFixed(0)}%` : ''}.
            </>
          }
          units="LPG imports by origin, kb/d, monthly (propane + butanes)"
          asOf={ob.rows.length ? fmtMonth(ob.rows.at(-1)!.month) : 'n/a'}
          source={`UN Comtrade, ${ob.name}'s customs imports by country of origin, HS 271112 (propane) and 271113 (butanes); tonnes converted at 12.4 and 10.8 bbl/t. Missing bars are months not yet reported.`}
          footer={
            <div className="mt-3">
              <Legend items={GROUPS.map((x) => ({ label: x.label, color: x.color, box: true }))} />
            </div>
          }
        >
          <div role="tablist" className="mb-3 inline-flex rounded-md border border-line p-0.5 text-[12.5px]">
            {originBuyers.map((b) => (
              <button
                key={b}
                type="button"
                role="tab"
                aria-selected={ob === g.imports_by_origin[b]}
                onClick={() => setBuyer(b)}
                className={`rounded px-3 py-1 font-medium ${ob === g.imports_by_origin[b] ? 'bg-accent text-on-accent' : 'text-muted hover:text-fg'}`}
              >
                {g.imports_by_origin[b].name}
              </button>
            ))}
          </div>
          <StackedBars rows={obRows} keys={GROUPS} yFormat={(n) => k0(n)} xLabel={(x) => shortMonth(x)} tickEvery={3} height={240} />
        </ChartCard>

        <ChartCard
          title={
            <>
              Sellers, as {sellersIn}&rsquo;s customs record them: the US supplies {usShare.toFixed(0)}% (vs {usSharePrior.toFixed(0)}% a year earlier); the Middle East
              {' '}{k0(meNow)} kb/d, {meNow >= mePrior ? 'up' : 'down'} from {k0(mePrior)}.
            </>
          }
          units={`Average kb/d into ${sellersIn}, last 12 months vs the 12 before`}
          asOf={`${fmtMonth(s.window[0])} to ${fmtMonth(s.window[1])}`}
          source={`UN Comtrade mirror trade: each seller measured from the buyers' customs records. A buyer is included when it reported at least 6 months in each 12-month window (${(['JP', 'KR', 'IN'] as const).map((b) => `${g.countries[b].name} ${s.months_reported[b]?.last12 ?? 0} of 12`).join(', ')}); its average uses only the months it reported.`}
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-[12.5px]">
              <thead>
                <tr className="border-b border-line text-[11px] uppercase tracking-wide text-subtle">
                  <th className="py-1.5 text-left font-medium">Seller</th>
                  {s.included.length > 1 &&
                    s.included.map((b) => (
                      <th key={b} className="py-1.5 pl-3 text-right font-medium">
                        {g.countries[b].name}
                      </th>
                    ))}
                  <th className="py-1.5 pl-3 text-right font-medium text-fg">Last 12 mo</th>
                  <th className="py-1.5 pl-3 text-right font-medium">Prior 12</th>
                  <th className="py-1.5 pl-3 text-right font-medium">Change</th>
                  <th className="py-1.5 pl-3 text-right font-medium">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {s.rows
                  .filter((r) => r.last12 >= 1 || r.prior12 >= 1)
                  .map((r) => (
                    <tr key={r.origin}>
                      <td className="py-1.5 pr-2 text-fg">
                        <span className="flex items-center gap-2">
                          <Swatch color={groupColor(r.group)} box />
                          {r.origin === 'US' ? 'United States' : r.origin}
                        </span>
                      </td>
                      {s.included.length > 1 && s.included.map((b) => (
                        <td key={b} className="num whitespace-nowrap py-1.5 pl-3 text-right text-muted">
                          {r.by_buyer[b] ? k0(r.by_buyer[b]) : '·'}
                        </td>
                      ))}
                      <td className="num whitespace-nowrap py-1.5 pl-3 text-right font-semibold text-fg">{k0(r.last12)}</td>
                      <td className="num whitespace-nowrap py-1.5 pl-3 text-right text-muted">{k0(r.prior12)}</td>
                      <td className="whitespace-nowrap py-1.5 pl-3 text-right">
                        <Chg a={r.last12} b={r.prior12} />
                      </td>
                      <td className="num whitespace-nowrap py-1.5 pl-3 text-right text-muted">{((r.last12 / sTot) * 100).toFixed(0)}%</td>
                    </tr>
                  ))}
                <tr className="border-t border-line-strong font-semibold">
                  <td className="py-1.5 text-fg">Total</td>
                  {s.included.length > 1 && <td colSpan={s.included.length} />}
                  <td className="num py-1.5 pl-3 text-right text-fg">{k0(sTot)}</td>
                  <td className="num py-1.5 pl-3 text-right text-muted">{k0(sTotPrior)}</td>
                  <td className="py-1.5 pl-3 text-right">
                    <Chg a={sTot} b={sTotPrior} />
                  </td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
        </ChartCard>

        {cx && cx.rows.length >= 6 && (
          <ChartCard
            title={
              <>
                Where Canadian propane goes: {k0(cxAsia(cx.last12))} kb/d to Asia over the last 12 months ({((cxAsia(cx.last12) / cxTot(cx.last12)) * 100).toFixed(0)}% of exports),
                with China {k0(cx.last12.China ?? 0)}, Japan {k0(cx.last12.Japan ?? 0)} and Korea {k0(cx.last12.Korea ?? 0)} kb/d.
              </>
            }
            units="Canada's propane and butane exports by destination, kb/d, monthly"
            asOf={cx.last12_to ? fmtMonth(cx.last12_to) : 'n/a'}
            source={`${cx.source}; tonnes converted at 12.4 bbl/t propane, 10.8 butanes. US volumes move by rail, pipeline and truck; Asian volumes by ship from Prince Rupert and Ferndale. The Exports tab has the CER split by mode.`}
            footer={
              <div className="mt-3">
                <Legend items={CX_KEYS.map((x) => ({ label: x.label, color: x.color, box: true }))} />
              </div>
            }
          >
            <StackedBars rows={cxRows} keys={CX_KEYS} yFormat={(n) => k0(n)} xLabel={(x) => shortMonth(x)} tickEvery={3} height={240} />
          </ChartCard>
        )}

        <section className="rounded-md border border-line bg-surface p-4 text-[12.5px] text-muted md:p-5">
          <h2 className="text-[15px] font-semibold text-fg">What the customs data shows, and what it cannot see</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            {reassigned > 0 && (
              <li>
                <span className="text-fg">Japan&rsquo;s customs show no Canadian propane from June 2025</span>, and every tonne under the US, yet Canada&rsquo;s own
                export records show cargoes to Japan every month. So Canada&rsquo;s reported volume is moved out of Japan&rsquo;s US line and shown as Canada
                (about {k0(reassigned)} kb/d a month on average over the last 12 months). The US share above is after that correction.
              </li>
            )}
            <li>
              <span className="text-fg">Qatar, the UAE, Iran and Russia</span> publish no monthly LPG balance to JODI, and Saudi Arabia reports refinery LPG
              only (its gas-plant output and exports show as zero). So sellers are measured from the buyers&rsquo; customs records instead.
            </li>
            <li>
              <span className="text-fg">Russia</span>
              {ru && ru.last12 >= 1 ? <> shows {k0(ru.last12)} kb/d into {sellersIn}.</> : <> does not show up in {sellersIn}&rsquo;s records.</>} Most Russian LPG moves by rail
              to China, Central Asia and Europe, which this view does not capture.
            </li>
            <li>
              <span className="text-fg">China</span>, the largest importer, is in the balance (JODI, to {fmtMonth(cn.now.month)}), but its imports by origin are not in
              the free monthly customs data, so it is missing from the seller table.
            </li>
            <li>
              Customs data arrives 2 to 4 months late. Latest by origin:{' '}
              {(['JP', 'KR', 'IN'] as const)
                .map((b) => `${g.countries[b].name} ${g.coverage.comtrade_monthly[b] ? fmtMonth(g.coverage.comtrade_monthly[b]!) : 'n/a'}`)
                .join(', ')}
              .{g.coverage.comtrade_note ? ' The free customs API has a daily quota; months not yet fetched fill in on the next weekly refresh.' : ''} The weekly US export
              numbers on the Balance tab are the fastest read on the trade.
            </li>
          </ul>
        </section>
      </div>
    </div>
  )
}

import { useMemo } from 'react'
import { header } from '../components/ui'
import type { Theme } from '../hooks'
import { ChartCard, Legend, LineChart, type Series } from './charts'
import { fmtDate, type NglData } from './data'
import { PAL } from './palette'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export default function BalanceTab({ d, theme }: { d: NglData; theme: Theme }) {
  const p = d.projection
  const c = PAL[theme]
  const start = new Date(`${p.season_start}T00:00:00Z`)
  const weekDate = (w: number) => new Date(start.getTime() + w * 7 * 86_400_000)
  const lastWeek = Math.max(...p.projection.base.map((x) => x.week))

  const series: Series[] = [
    { key: 'avg', label: '5-year average', color: c.muted, dash: '2 4', width: 1.5, points: p.band.map((b) => [b.week, b.avg]) },
    { key: 'loose', label: 'Loose (mild, exports −5%)', color: c.loose, dash: '5 4', points: p.projection.loose.map((x) => [x.week, x.value]) },
    { key: 'tight', label: 'Tight (cold, exports +5%)', color: c.tight, dash: '5 4', points: p.projection.tight.map((x) => [x.week, x.value]) },
    { key: 'base', label: 'Base projection', color: c.accent, dash: '5 4', points: p.projection.base.map((x) => [x.week, x.value]) },
    { key: 'cur', label: `${p.season} season`, color: c.accent, width: 2.5, points: p.current.map((x) => [x.week, x.value]) },
  ]
  const xTicks = Array.from({ length: lastWeek + 1 }, (_, w) => w)
    .filter((w) => {
      const dt = weekDate(w)
      return dt.getUTCDate() <= 7 && dt.getUTCMonth() % 2 === 1
    })
    .map((w) => ({ x: w, label: MON[weekDate(w).getUTCMonth()] }))
  const bandAt = (w: number) => p.band.find((b) => b.week === w)
  const eom = p.end_of_march
  const vs = (v: number) => (eom.five_year_avg_mmb == null ? '' : `${v - eom.five_year_avg_mmb >= 0 ? '+' : '−'}${Math.abs(v - eom.five_year_avg_mmb).toFixed(1)}`)
  const above = p.vs_5yr_avg_mmb >= 0

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 md:px-6">
        <header>
          <h1 className={header}>US propane balance</h1>
          <p className="mt-1 max-w-2xl text-[13px] text-muted">
            Weekly US propane and propylene stocks against the prior five seasons, and where the stock-flow balance puts them at the end of
            March under three winters.
          </p>
        </header>

        <ChartCard
          title={
            <>
              US propane stocks are {Math.abs(p.vs_5yr_avg_mmb).toFixed(1)} million bbl {above ? 'above' : 'below'} the 5-year average heading into
              peak winter draws; the base case ends March at {eom.base.toFixed(1)} million bbl.
            </>
          }
          units="Million barrels, week ending Friday"
          asOf={fmtDate(p.as_of)}
          source={`U.S. EIA Weekly Petroleum Status Report (series WPRSTUS1 and weekly supply flows). Band: ${p.band_seasons} seasons. Weather: NOAA CPC degree days for propane-heating households. Projection: author's model (see Method).`}
          footer={
            <div className="mt-3 space-y-3">
              <Legend
                items={[
                  { label: `${p.season} season`, color: c.accent },
                  { label: 'Base projection', color: c.accent, dash: '5 4' },
                  { label: 'Tight (cold, exports +5%)', color: c.tight, dash: '5 4' },
                  { label: 'Loose (mild, exports −5%)', color: c.loose, dash: '5 4' },
                  { label: '5-year average', color: c.muted, dash: '2 4' },
                  { label: '5-year range', color: c.band, box: true },
                ]}
              />
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <caption className="mb-1 text-left text-[12px] text-subtle">End of March ({fmtDate(eom.date)}), million bbl</caption>
                  <thead className="text-[11px] uppercase tracking-wide text-subtle">
                    <tr>
                      <th className="py-1.5 text-left font-medium">Scenario</th>
                      <th className="py-1.5 text-right font-medium">Stocks</th>
                      <th className="py-1.5 text-right font-medium">vs 5-yr avg</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {(['tight', 'base', 'loose'] as const).map((k) => (
                      <tr key={k}>
                        <td className="py-1.5 text-muted">
                          {k === 'base' ? 'Base (normal weather)' : k === 'tight' ? 'Tight' : 'Loose'}
                          {k !== 'base' && <div className="text-[11px] text-subtle">{p.scenarios[k].label}</div>}
                        </td>
                        <td className="num py-1.5 text-right text-fg">{eom[k].toFixed(1)}</td>
                        <td className="num py-1.5 text-right text-fg">{vs(eom[k])}</td>
                      </tr>
                    ))}
                    {eom.five_year_avg_mmb != null && (
                      <tr>
                        <td className="py-1.5 text-muted">5-year average</td>
                        <td className="num py-1.5 text-right text-fg">{eom.five_year_avg_mmb.toFixed(1)}</td>
                        <td />
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <p className="text-[12px] text-muted">
                Back-tested from the same week in the last {p.backtest.length} winters, the base case missed end-of-March stocks by{' '}
                <span className="num text-fg">{p.backtest_mean_abs_error_mmb?.toFixed(1)} million bbl</span> on average. Details in Method.
              </p>
            </div>
          }
        >
          <LineChart
            series={series}
            band={{ lo: p.band.map((b) => [b.week, b.min]), hi: p.band.map((b) => [b.week, b.max]), label: '5-year range' }}
            xDomain={[0, lastWeek]}
            xTicks={xTicks}
            xLabel={(w) => `Week ending ${fmtDate(weekDate(w).toISOString())}`}
            yFormat={(n) => n.toFixed(0)}
            yUnit="million barrels"
            extraRows={(w) => {
              const b = bandAt(w)
              return b ? [{ label: '5-year range', value: `${b.min.toFixed(1)} to ${b.max.toFixed(1)}` }] : []
            }}
          />
        </ChartCard>

        <WeeklyTable d={d} />
      </div>
    </div>
  )
}

function WeeklyTable({ d }: { d: NglData }) {
  const s = d.weekly.series
  const rows = useMemo(() => {
    const map = (k: keyof typeof s) => new Map(s[k].data.map((o) => [o.period, o.value]))
    const dates = s.stocks.data.map((o) => o.period)
    const n = dates.length
    const last4 = dates.slice(n - 4)
    const shift = (iso: string) => {
      // same week last year: 52 weeks earlier
      const t = new Date(`${iso}T00:00:00Z`).getTime() - 364 * 86_400_000
      return new Date(t).toISOString().slice(0, 10)
    }
    const ly4 = last4.map(shift)
    const stocks = map('stocks')
    const stockChange = (iso: string) => {
      const i = dates.indexOf(iso)
      return i > 0 ? (stocks.get(iso)! - stocks.get(dates[i - 1])!) / 7 : NaN
    }
    const avg = (vals: number[]) => vals.reduce((a, b) => a + b, 0) / vals.length
    const flow = (k: keyof typeof s, label: string, note?: string) => {
      const m = map(k)
      const latest = m.get(dates[n - 1])!
      const a4 = avg(last4.map((x) => m.get(x)!))
      const l4 = avg(ly4.map((x) => m.get(x) ?? NaN))
      return { label, note, latest, a4, l4, yoy: a4 - l4 }
    }
    const sc = (xs: string[]) => avg(xs.map(stockChange))
    return {
      latestDate: dates[n - 1],
      flows: [
        flow('production', 'Production', 'Gas plants and refineries'),
        flow('imports', 'Imports', 'Mostly from Canada'),
        flow('exports', 'Exports'),
        flow('product_supplied', 'Product supplied', 'Demand proxy'),
        { label: 'Stock change', note: 'Build (+) or draw (−)', latest: stockChange(dates[n - 1]), a4: sc(last4), l4: sc(ly4), yoy: sc(last4) - sc(ly4) },
      ],
    }
  }, [s])
  const f = (v: number) => (Number.isFinite(v) ? `${v < 0 ? '−' : ''}${Math.abs(Math.round(v)).toLocaleString('en-US')}` : 'n/a')
  const fs = (v: number) => (Number.isFinite(v) ? `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v)).toLocaleString('en-US')}` : 'n/a')
  return (
    <ChartCard
      title="US weekly propane balance"
      units="Thousand barrels per day"
      asOf={`week ending ${fmtDate(rows.latestDate)}`}
      source="U.S. EIA Weekly Petroleum Status Report: WPRTP_NUS_2, WPRIM_NUS-Z00_2, W_EPLLPZ_EEX_NUS-Z00_MBBLD, WPRUP_NUS_2, WPRSTUS1. Stock change is the weekly stock change divided by 7."
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-[13px]">
          <thead className="text-[11px] uppercase tracking-wide text-subtle">
            <tr>
              <th className="py-1.5 text-left font-medium" />
              <th className="py-1.5 text-right font-medium">Latest week</th>
              <th className="py-1.5 text-right font-medium">4-week avg</th>
              <th className="py-1.5 text-right font-medium">Same 4 wks last yr</th>
              <th className="py-1.5 text-right font-medium">Change y/y</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.flows.map((r) => (
              <tr key={r.label}>
                <td className="py-2">
                  <div className="text-fg">{r.label}</div>
                  {r.note && <div className="text-[11px] text-subtle">{r.note}</div>}
                </td>
                <td className="num py-2 text-right text-fg">{f(r.latest)}</td>
                <td className="num py-2 text-right text-fg">{f(r.a4)}</td>
                <td className="num py-2 text-right text-muted">{f(r.l4)}</td>
                <td className="num py-2 text-right text-fg">{fs(r.yoy)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ChartCard>
  )
}

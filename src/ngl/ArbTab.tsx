import { header } from '../components/ui'
import type { Theme } from '../hooks'
import { ChartCard, Legend, LineChart } from './charts'
import { ASSUME, bbl, cpg, fmtDate, fmtMonth, sbbl, type ArbResult, type NglData, type RouteResult } from './data'
import { PAL } from './palette'

export default function ArbTab({ d, theme, arb }: { d: NglData; theme: Theme; arb: ArbResult }) {
  const c = PAL[theme]
  const westWins = arb.winner === 'west_coast'
  const h = d.arb.history
  const host = (u: string) => {
    try {
      return new URL(u).hostname.replace(/^www\./, '')
    } catch {
      return ''
    }
  }
  const lastFull = [...h].reverse().find((x) => x.a_spread != null)

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 md:px-6">
        <header>
          <h1 className={header}>Export arbitrage: Gulf vs West Coast</h1>
          <p className="mt-1 max-w-2xl text-[13px] text-muted">
            Which export route to Asia pays more right now? Each route&rsquo;s netback is compared with the barrel&rsquo;s home market: Mont Belvieu
            for the US Gulf, and Conway less rail for a barrel at Edmonton. A positive spread means the arb is open. Move any input in Inputs.
          </p>
        </header>

        <section className="rounded-md border border-line bg-surface p-4 md:p-5">
          <p className="text-[15px] font-semibold leading-snug text-fg md:text-[16px]">
            The {westWins ? 'Canadian West Coast' : 'US Gulf'} route wins by <span className="num text-accent">{bbl(arb.margin)}/bbl</span> (
            <span className="num">{cpg(arb.margin)}/gal</span>) against its home market.
          </p>
          <p className="mt-1 text-[12px] text-subtle">
            Asian price {bbl(arb.asia)}/bbl ({cpg(arb.asia)}/gal) from Saudi CP {fmtMonth(d.arb.latest.cp_month)}. Mont Belvieu from EIA,{' '}
            {fmtDate(d.arb.latest.belvieu_date)}. Freight, fees and rail: {ASSUME.toLowerCase()}.
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <RouteCard title="Route A: US Gulf Coast to Japan" r={arb.gulf} wins={!westWins} color={c.gulf} netAt="Mont Belvieu" />
            <RouteCard title="Route B: Canadian West Coast to Japan" r={arb.west} wins={westWins} color={c.west} netAt="Edmonton" />
          </div>
        </section>

        <ChartCard
          title={
            lastFull ? (
              (() => {
                const done = h.filter((x) => x.winner)
                const westAll = done.every((x) => x.winner === 'west_coast')
                const gulfShut = (lastFull.a_spread ?? 0) < 0 && (lastFull.freight_usgc_usd_t ?? 0) > 250
                return (
                  <>
                    {westAll
                      ? `The West Coast route paid more than the Gulf in every month with data since ${fmtMonth(done[0].month)}`
                      : `The West Coast route paid more than the Gulf in ${done.filter((x) => x.winner === 'west_coast').length} of ${done.length} months`}
                    {gulfShut ? `; record VLGC freight has kept the Gulf spot arb shut (${sbbl(lastFull.a_spread!)}/bbl in ${fmtMonth(lastFull.month)}).` : '.'}
                  </>
                )
              })()
            ) : (
              'Monthly arb spread by route'
            )
          }
          units="Arb spread vs home market, US$/bbl, monthly"
          asOf={fmtMonth(h.at(-1)!.month)}
          source="Saudi Aramco propane CP (public announcements, see table); EIA Mont Belvieu monthly average; US Gulf to Japan VLGC freight from dated public reports (Clarksons 2025 average, RBN, Baltic via Alupetra; gaps interpolated)."
          footer={
            <div className="mt-3 space-y-1.5">
              <Legend
                items={[
                  { label: 'Route B: West Coast spread', color: c.west },
                  { label: 'Route A: Gulf spread', color: c.gulf },
                ]}
              />
              <p className="text-[12px] text-muted">{d.arb.history_note} Gaps are months where the CP is not yet confirmed.</p>
            </div>
          }
        >
          <LineChart
            series={[
              { key: 'b', label: 'West Coast', color: c.west, points: h.map((x, i) => [i, x.b_spread ?? null]) },
              { key: 'a', label: 'Gulf', color: c.gulf, points: h.map((x, i) => [i, x.a_spread ?? null]) },
            ]}
            xDomain={[0, h.length - 1]}
            xTicks={h.map((x, i) => ({ x: i, label: fmtMonth(x.month).replace(' 20', " '") })).filter((_, i) => i % 3 === 0)}
            xLabel={(i) => fmtMonth(h[i].month)}
            yFormat={(n) => `${n < 0 ? '−' : ''}$${Math.abs(n).toFixed(0)}`}
            yUnit="US dollars per barrel"
            zero
            extraRows={(i) =>
              h[i].pending
                ? [{ label: 'CP', value: 'pending' }]
                : [
                    { label: 'Saudi CP', value: `$${h[i].cp_usd_t}/t` },
                    { label: 'Mont Belvieu', value: `${h[i].belvieu_cpg?.toFixed(1)}¢/gal` },
                    { label: 'Gulf freight', value: `$${h[i].freight_usgc_usd_t?.toFixed(0)}/t${h[i].freight_interpolated ? ' (interp.)' : ''}` },
                  ]
            }
          />
        </ChartCard>

        <section className="rounded-md border border-line bg-surface p-4 md:p-5">
          <h2 className="text-[15px] font-semibold text-fg">Saudi Aramco propane contract price (CP)</h2>
          <p className="mt-0.5 text-[12px] text-subtle">US$ per tonne, monthly. Public announcements as reported; a public proxy for the Far East Index.</p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[480px] text-[13px]">
              <thead className="text-[11px] uppercase tracking-wide text-subtle">
                <tr>
                  <th className="py-1.5 text-left font-medium">Month</th>
                  <th className="py-1.5 text-right font-medium">Propane CP</th>
                  <th className="py-1.5 pl-4 text-left font-medium">Reported by</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {[...d.arb.cp].reverse().map((r) => (
                  <tr key={r.month}>
                    <td className="py-1.5 text-muted">{fmtMonth(r.month)}</td>
                    <td className="num whitespace-nowrap py-1.5 pl-3 text-right text-fg">{r.cp == null ? 'pending' : `$${r.cp}`}</td>
                    <td className="py-1.5 pl-4 text-[12px] text-subtle">
                      {host(r.source_url)}
                      {r.note ? `${host(r.source_url) ? ' · ' : ''}${r.note}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  )
}

function RouteCard({ title, r, wins, color, netAt }: { title: string; r: RouteResult; wins: boolean; color: string; netAt: string }) {
  return (
    <div className={`rounded-md border p-3.5 ${wins ? 'border-accent' : 'border-line'}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-[13.5px] font-semibold text-fg">
          <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color }} />
          {title}
        </h3>
        {wins && <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-accent">Wins</span>}
      </div>
      <table className="mt-2 w-full text-[13px]">
        <thead className="text-[10.5px] uppercase tracking-wide text-subtle">
          <tr>
            <th className="py-1 text-left font-medium" />
            <th className="py-1 text-right font-medium">$/bbl</th>
            <th className="py-1 text-right font-medium">¢/gal</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {r.legs.map((l) => (
            <tr key={l.label}>
              <td className="py-1.5 text-muted">{l.label}</td>
              <td className="num whitespace-nowrap py-1.5 pl-3 text-right text-fg">{bbl(l.usdBbl)}</td>
              <td className="num whitespace-nowrap py-1.5 pl-3 text-right text-muted">{cpg(l.usdBbl)}</td>
            </tr>
          ))}
          <tr className="font-semibold">
            <td className="py-1.5 text-fg">Netback at {netAt}</td>
            <td className="num whitespace-nowrap py-1.5 pl-3 text-right text-fg">{bbl(r.netback)}</td>
            <td className="num whitespace-nowrap py-1.5 pl-3 text-right text-muted">{cpg(r.netback)}</td>
          </tr>
          {r.domesticLegs.map((l) => (
            <tr key={l.label} className="text-[12.5px]">
              <td className="py-1 pl-2 text-subtle">{l.label}</td>
              <td className="num whitespace-nowrap py-1 pl-3 text-right text-muted">{bbl(l.usdBbl)}</td>
              <td className="num whitespace-nowrap py-1 pl-3 text-right text-subtle">{cpg(l.usdBbl)}</td>
            </tr>
          ))}
          <tr>
            <td className="py-1.5 text-muted">Home market: {r.domesticLabel}</td>
            <td className="num whitespace-nowrap py-1.5 pl-3 text-right text-fg">{bbl(r.domestic)}</td>
            <td className="num whitespace-nowrap py-1.5 pl-3 text-right text-muted">{cpg(r.domestic)}</td>
          </tr>
          <tr className="font-semibold">
            <td className="py-1.5 text-fg">Arb spread</td>
            <td className={`num whitespace-nowrap py-1.5 pl-3 text-right ${r.spread >= 0 ? 'text-up' : 'text-down'}`}>
              {r.spread >= 0 ? '▲' : '▼'} {sbbl(r.spread)}
            </td>
            <td className="num whitespace-nowrap py-1.5 pl-3 text-right text-muted">{cpg(r.spread)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}

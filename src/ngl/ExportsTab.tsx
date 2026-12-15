import { useState } from 'react'
import { header } from '../components/ui'
import type { Theme } from '../hooks'
import { ChartCard, Legend, LineChart, StackedBars } from './charts'
import { fmtDate, fmtMonth, type NglData } from './data'
import { PAL } from './palette'

const SRC = 'Canada Energy Regulator, Commodity Statistics: NGL export volume by transport mode and by destination (Propane). Converted from m³ at 6.2898 bbl/m³.'

export default function ExportsTab({ d, theme }: { d: NglData; theme: Theme }) {
  const c = PAL[theme]
  const [view, setView] = useState<'mode' | 'dest'>('mode')
  const e = d.exports
  const modes = e.by_mode.slice(-36)
  const last = modes.at(-1)!
  const lyMonth = `${Number(last.month.slice(0, 4)) - 1}${last.month.slice(4)}`
  const ly = e.by_mode.find((r) => r.month === lyMonth)
  const share = (r?: { marine: number; total: number }) => (r && r.total ? (r.marine / r.total) * 100 : NaN)

  const dest = e.by_destination.slice(-36)
  const over = (r: Record<string, number>) => (r['Total Non-USA'] / (r['Total U.S.'] + r['Total Non-USA'])) * 100
  const dLast = dest.at(-1)!
  const dLy = e.by_destination.find((r) => r.month === lyMonth)
  const keys = [
    { key: 'rail', label: 'Rail', color: c.modes.rail },
    { key: 'pipeline', label: 'Pipeline', color: c.modes.pipeline },
    { key: 'truck', label: 'Truck', color: c.modes.truck },
    { key: 'marine', label: 'Marine', color: c.modes.marine },
  ]
  const asOf = fmtMonth(e.as_of)

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 md:px-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className={header}>Canadian propane exports</h1>
            <p className="mt-1 max-w-2xl text-[13px] text-muted">
              Where Canadian propane leaves the country, and how. Rail feeds both the US market and the West Coast terminals; marine is the
              Prince Rupert and BC coast export lane to Asia. CER monthly data lags about two months.
            </p>
          </div>
          <div role="tablist" className="flex rounded-md border border-line p-0.5 text-[12px]">
            {(
              [
                ['mode', 'By mode'],
                ['dest', 'US vs overseas'],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                role="tab"
                aria-selected={view === k}
                onClick={() => setView(k)}
                className={`rounded px-2.5 py-1 font-medium ${view === k ? 'bg-accent-soft text-accent' : 'text-muted hover:text-fg'}`}
              >
                {l}
              </button>
            ))}
          </div>
        </header>

        {view === 'mode' ? (
          <ChartCard
            title={
              <>
                Marine exports were {share(last).toFixed(0)}% of Canadian propane exports in {fmtMonth(last.month)}
                {ly ? `, ${share(last) >= share(ly) ? 'up' : 'down'} from ${share(ly).toFixed(0)}% a year earlier` : ''}.
              </>
            }
            units="Thousand barrels per day, monthly"
            asOf={asOf}
            source={SRC}
            footer={
              <div className="mt-3">
                <Legend items={keys.map((k) => ({ label: k.label, color: k.color, box: true }))} />
              </div>
            }
          >
            <StackedBars
              rows={modes.map((r) => ({ x: r.month, values: { rail: r.rail, pipeline: r.pipeline, truck: r.truck, marine: r.marine } }))}
              keys={keys}
              yFormat={(n) => n.toFixed(0)}
              xLabel={(m) => fmtMonth(m).replace(' 20', " '")}
              tickEvery={6}
            />
          </ChartCard>
        ) : (
          <ChartCard
            title={
              <>
                Overseas buyers took {over(dLast).toFixed(0)}% of Canadian propane exports in {fmtMonth(dLast.month)}
                {dLy ? `, against ${over(dLy).toFixed(0)}% a year earlier` : ''}; the rest went to the US.
              </>
            }
            units="Share of Canadian propane exports, %, monthly"
            asOf={asOf}
            source={SRC}
            footer={
              <div className="mt-3 space-y-2">
                <Legend items={[{ label: 'Overseas (non-US) share', color: c.west }]} />
                <p className="text-[12px] text-muted">
                  Latest month: US {dLast['Total U.S.'].toFixed(0)} kb/d (Midwest PADD II {dLast['PADD II'].toFixed(0)}, West Coast PADD V{' '}
                  {dLast['PADD V'].toFixed(0)}, East Coast PADD I {dLast['PADD I'].toFixed(0)}), overseas {dLast['Total Non-USA'].toFixed(0)} kb/d.
                </p>
              </div>
            }
          >
            <LineChart
              series={[{ key: 'over', label: 'Overseas share', color: c.west, points: dest.map((r, i) => [i, over(r)]) }]}
              xDomain={[0, dest.length - 1]}
              xTicks={dest.map((r, i) => ({ x: i, label: fmtMonth(r.month).replace(' 20', " '") })).filter((_, i) => i % 6 === 0)}
              xLabel={(i) => fmtMonth(dest[i].month)}
              yFormat={(n) => `${n.toFixed(0)}%`}
              yUnit="percent"
              extraRows={(i) => [
                { label: 'To the US', value: `${dest[i]['Total U.S.'].toFixed(0)} kb/d` },
                { label: 'Overseas', value: `${dest[i]['Total Non-USA'].toFixed(0)} kb/d` },
              ]}
            />
          </ChartCard>
        )}
        <p className="text-[12px] text-subtle">Data retrieved {fmtDate(e.retrieved_at)}.</p>
      </div>
    </div>
  )
}

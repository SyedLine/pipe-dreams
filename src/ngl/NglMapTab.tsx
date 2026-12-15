import { useMemo, useState } from 'react'
import { floating } from '../components/ui'
import type { Theme } from '../hooks'
import { bbl, cpg, fmtDate, sbbl, type ArbResult, type NglData, type RouteResult } from './data'
import NglMapView, { type Padding } from './NglMapView'
import { PAL } from './palette'
import { laneById } from '../lanes'
import { NGL_ROUTES, ROUTE_GROUP_LABEL, type RouteGroup } from './routes'
import { Markdown } from './text'

interface Props {
  d: NglData
  theme: Theme
  arb: ArbResult
  isPhone: boolean
}

export default function NglMapTab({ d, theme, arb, isPhone }: Props) {
  const [selected, setSelected] = useState<RouteGroup | null>(null)
  const [hover, setHover] = useState<RouteGroup | null>(null)
  const [node, setNode] = useState<string | null>(null)
  const c = PAL[theme]
  const railGrey = laneById['rail-usgc'].color[theme]
  const winner = arb.winner === 'west_coast' ? 'west' : 'gulf'
  const v = d.content.assumptions.voyage_days
  const padding: Padding = useMemo(
    () => (isPhone ? { top: 110, right: 16, bottom: selected ? 360 : 60, left: 16 } : { top: 120, right: selected ? 400 : 40, bottom: 50, left: 40 }),
    [isPhone, selected],
  )
  const n = d.content.nodes.find((x) => x.id === node)
  const westWins = winner === 'west'
  const note = d.content.desk_note.trim()

  return (
    <div className="absolute inset-0">
      <NglMapView
        theme={theme}
        nodes={d.content.nodes}
        winner={winner}
        active={selected ?? hover}
        world={selected === 'gulf'}
        padding={padding}
        onHover={setHover}
        onRoute={(g) => {
          setNode(null)
          setSelected(g)
        }}
        onNode={(id) => {
          setSelected(null)
          setNode(id)
        }}
      />

      {/* Takeaway + desk note */}
      <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-col gap-2 md:inset-x-4 md:top-4 md:max-w-xl">
        {isPhone ? (
          <div className={`${floating} pointer-events-auto px-3 py-2`}>
            <p className="text-[13px] font-semibold leading-snug text-fg">
              {westWins ? 'West Coast' : 'Gulf'} route wins by <span className="num text-accent">{bbl(arb.margin)}/bbl</span>. Japan in{' '}
              {v.prince_rupert_japan.value} days from Prince Rupert vs {v.usgc_japan_panama.value} from the Gulf.
            </p>
          </div>
        ) : (
        <div className={`${floating} pointer-events-auto px-3.5 py-2.5`}>
          <p className="text-[13.5px] font-semibold leading-snug text-fg md:text-[15px]">
            West Coast propane reaches Japan in about {v.prince_rupert_japan.value} days, against {v.usgc_japan_panama.value} from the US Gulf via
            Panama. This month the {westWins ? 'West Coast' : 'Gulf'} route nets <span className="num text-accent">{bbl(arb.margin)}/bbl</span> more
            against its home market.
          </p>
          <p className="mt-1 text-[11px] text-subtle">
            Arb spread vs home market: West Coast <span className="num">{sbbl(arb.west.spread)}</span>, Gulf{' '}
            <span className="num">{sbbl(arb.gulf.spread)}</span> per bbl · Saudi CP {d.arb.latest.cp_month}, Mont Belvieu{' '}
            {fmtDate(d.arb.latest.belvieu_date)} · Voyage days are assumptions
          </p>
        </div>
        )}
        {note && !isPhone && (
          <div className={`${floating} pointer-events-auto max-h-52 overflow-y-auto px-3.5 py-2.5 text-[12.5px] text-muted`}>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-accent">Desk note</div>
            <Markdown text={note} />
            <p className="mt-1.5 text-[11px] text-subtle">Last updated {fmtDate(d.meta.built_at)}</p>
          </div>
        )}
      </div>

      {/* Legend */}
      {isPhone && !selected && !node && (
        <div className={`${floating} absolute bottom-9 left-3 flex items-center gap-3 px-2.5 py-1.5 text-[11px] text-muted`}>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-[3px] w-4 rounded" style={{ background: c.west }} />
            West Coast
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-[3px] w-4 rounded" style={{ background: c.gulf }} />
            US Gulf
          </span>
          <span>Glow = winner</span>
        </div>
      )}
      {!isPhone && (
        <div className={`${floating} absolute bottom-3 left-3 px-3 py-2 text-[11.5px] text-muted md:bottom-4 md:left-4`}>
          {(
            [
              ['west', 'Canadian West Coast to Asia', c.west],
              ['gulf', 'US Gulf to Asia (Panama; dashed: Cape)', c.gulf],
              ['domestic', 'Domestic flows (rail to Conway)', railGrey],
            ] as const
          ).map(([g, label, col]) => (
            <div key={g} className="mt-1 flex items-center gap-2 first:mt-0">
              <span
                className="inline-block h-[3px] w-5 rounded"
                style={{ background: col, boxShadow: g === winner ? `0 0 6px ${col}` : undefined }}
              />
              <span className={g === winner ? 'font-semibold text-fg' : ''}>{label}{g === winner ? ' · wins' : ''}</span>
            </div>
          ))}
          <div className="mt-1.5 text-[11px] text-subtle">Solid pipe · ties rail · dotted tanker. Uniform widths: no public route volumes.</div>
        </div>
      )}

      {/* Route panel */}
      {selected && selected !== 'domestic' && (
        <RoutePanel
          group={selected}
          r={selected === 'west' ? arb.west : arb.gulf}
          other={selected === 'west' ? arb.gulf : arb.west}
          wins={(selected === 'west') === westWins}
          days={selected === 'west' ? v.prince_rupert_japan.value : v.usgc_japan_panama.value}
          altDays={selected === 'gulf' ? v.usgc_japan_cape.value : v.ferndale_japan.value}
          color={selected === 'west' ? c.west : c.gulf}
          isPhone={isPhone}
          onClose={() => setSelected(null)}
        />
      )}
      {selected === 'domestic' && (
        <Panel isPhone={isPhone} onClose={() => setSelected(null)} title="Domestic alternative: rail to Conway">
          <p className="text-[13px] text-muted">
            The barrel at Edmonton that is not exported by sea can rail to Conway, Kansas. Its value at Edmonton is the West Coast route&rsquo;s
            benchmark.
          </p>
          <Rows rows={arb.west.domesticLegs.map((l) => ({ label: l.label, v: l.usdBbl }))} total={{ label: 'Netback at Edmonton via Conway', v: arb.west.domestic }} />
          <p className="mt-2 text-[12px] text-subtle">Montney gas liquids reach the Edmonton fractionation hub by pipeline before either route.</p>
        </Panel>
      )}

      {/* Node card */}
      {n && (
        <Panel isPhone={isPhone} onClose={() => setNode(null)} title={n.name}>
          <p className="text-[12px] text-subtle">{n.owner}</p>
          <p className="mt-1.5 text-[13px] text-fg">{n.desc}</p>
          <p className="mt-2 text-[11px] text-subtle">
            Source: {n.source}
            {n.approx ? ' · marker placed at the nearest town; location approximate' : ''}
          </p>
        </Panel>
      )}
    </div>
  )
}

function Panel({ title, children, onClose, isPhone }: { title: string; children: React.ReactNode; onClose: () => void; isPhone: boolean }) {
  return (
    <aside
      className={`${floating} absolute z-20 overflow-y-auto p-4 ${
        isPhone ? 'inset-x-0 bottom-0 max-h-[52%] rounded-b-none' : 'bottom-4 right-4 top-4 w-[360px]'
      }`}
    >
      <div className="mb-2 flex items-start justify-between gap-3">
        <h2 className="text-[15px] font-semibold leading-snug text-fg">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted hover:bg-sunken hover:text-fg">
          ✕
        </button>
      </div>
      {children}
    </aside>
  )
}

function Rows({ rows, total }: { rows: { label: string; v: number }[]; total: { label: string; v: number } }) {
  return (
    <table className="mt-2 w-full text-[13px]">
      <thead className="text-[10.5px] uppercase tracking-wide text-subtle">
        <tr>
          <th className="py-1 text-left font-medium" />
          <th className="py-1 text-right font-medium">$/bbl</th>
          <th className="py-1 text-right font-medium">¢/gal</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {rows.map((r) => (
            <tr key={r.label}>
              <td className="py-1.5 text-muted">{r.label}</td>
              <td className="num whitespace-nowrap py-1.5 pl-3 text-right text-fg">{bbl(r.v)}</td>
              <td className="num whitespace-nowrap py-1.5 pl-3 text-right text-muted">{cpg(r.v)}</td>
            </tr>
          ))}
        <tr className="font-semibold">
          <td className="py-1.5 text-fg">{total.label}</td>
          <td className="num whitespace-nowrap py-1.5 pl-3 text-right text-fg">{bbl(total.v)}</td>
          <td className="num whitespace-nowrap py-1.5 pl-3 text-right text-muted">{cpg(total.v)}</td>
        </tr>
      </tbody>
    </table>
  )
}

function RoutePanel({
  group,
  r,
  other,
  wins,
  days,
  altDays,
  color,
  isPhone,
  onClose,
}: {
  group: 'west' | 'gulf'
  r: RouteResult
  other: RouteResult
  wins: boolean
  days: number
  altDays: number
  color: string
  isPhone: boolean
  onClose: () => void
}) {
  const marine = NGL_ROUTES.filter((x) => x.group === group && x.mode === 'marine' && x.voyage)
  return (
    <Panel isPhone={isPhone} onClose={onClose} title={ROUTE_GROUP_LABEL[group]}>
      <div className="flex items-center gap-2 text-[12px]">
        <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color }} />
        <span className={wins ? 'font-semibold text-accent' : 'text-muted'}>{wins ? 'Winning route this month' : 'Losing route this month'}</span>
      </div>
      <Rows rows={r.legs.map((l) => ({ label: l.label, v: l.usdBbl }))} total={{ label: `Netback at ${group === 'west' ? 'Edmonton' : 'Mont Belvieu'}`, v: r.netback }} />
      <table className="mt-1 w-full text-[13px]">
        <tbody className="divide-y divide-line">
          <tr>
            <td className="py-1.5 text-muted">{r.domesticLabel}</td>
            <td className="num whitespace-nowrap py-1.5 pl-3 text-right text-fg">{bbl(r.domestic)}</td>
            <td className="num w-16 whitespace-nowrap py-1.5 pl-3 text-right text-muted">{cpg(r.domestic)}</td>
          </tr>
          <tr className="font-semibold">
            <td className="py-1.5 text-fg">Spread vs home market</td>
            <td className={`num whitespace-nowrap py-1.5 pl-3 text-right ${r.spread >= 0 ? 'text-up' : 'text-down'}`}>
              {r.spread >= 0 ? '▲' : '▼'} {sbbl(r.spread)}
            </td>
            <td className="num whitespace-nowrap py-1.5 pl-3 text-right text-muted">{cpg(r.spread)}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-2 text-[12px] text-muted">
        {wins ? 'Beats' : 'Trails'} the other route by <span className="num text-fg">{bbl(Math.abs(r.spread - other.spread))}/bbl</span>.
      </p>
      <div className="mt-3 border-t border-line pt-2 text-[12px] text-muted">
        <div className="mb-1 text-[11px] uppercase tracking-wide text-subtle">Voyage (assumption)</div>
        {marine.map((m) => (
          <div key={m.id} className="flex justify-between gap-2">
            <span>{m.name.replace('VLGC, ', '')}</span>
            <span className="num text-fg">{m.alt ? altDays : m.voyage === 'ferndale_japan' ? altDays : days} days</span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-subtle">Adjust prices, freight, fees and rail in Inputs. Illustrative assumptions.</p>
    </Panel>
  )
}

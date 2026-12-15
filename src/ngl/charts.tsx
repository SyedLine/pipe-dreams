import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

/** Shared SVG charts for the NGL desk: thin marks, recessive axes, crosshair tooltip, one y-axis. */

export interface Series {
  key: string
  label: string
  color: string
  dash?: string
  width?: number
  points: [number, number | null][]
}

interface LineProps {
  series: Series[]
  band?: { lo: [number, number][]; hi: [number, number][]; label: string }
  xDomain: [number, number]
  xTicks: { x: number; label: string }[]
  /** Tooltip heading for an x value */
  xLabel: (x: number) => string
  yFormat: (n: number) => string
  yUnit: string
  zero?: boolean
  height?: number
  /** Extra rows in the tooltip for an x (e.g. band min/max) */
  extraRows?: (x: number) => { label: string; value: string }[]
}

const PAD = { l: 44, r: 12, t: 10, b: 26 }

/** Draw at the container's real pixel width so axis text stays readable on phones. */
function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(720)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

function niceTicks(lo: number, hi: number, n = 5): number[] {
  const span = hi - lo || 1
  const step0 = span / n
  const mag = 10 ** Math.floor(Math.log10(step0))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n) ?? 10 * mag
  const out: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v * 1e6) / 1e6)
  return out
}

export function LineChart({ series, band, xDomain, xTicks, xLabel, yFormat, yUnit, zero, height = 300, extraRows }: LineProps) {
  const [box, W] = useWidth()
  const H = W < 520 ? Math.round(height * 0.8) : height
  const svgRef = useRef<SVGSVGElement>(null)
  const [hx, setHx] = useState<number | null>(null)

  const { y, yTicks, x } = useMemo(() => {
    const vals: number[] = []
    for (const s of series) for (const [, v] of s.points) if (v != null) vals.push(v)
    if (band) for (const [, v] of [...band.lo, ...band.hi]) vals.push(v)
    if (zero) vals.push(0)
    let lo = Math.min(...vals)
    let hi = Math.max(...vals)
    const pad = (hi - lo) * 0.06 || 1
    lo -= pad
    hi += pad
    const ticks = niceTicks(lo, hi)
    lo = Math.min(lo, ticks[0])
    hi = Math.max(hi, ticks.at(-1)!)
    const yS = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b)
    const xS = (v: number) => PAD.l + ((v - xDomain[0]) / (xDomain[1] - xDomain[0])) * (W - PAD.l - PAD.r)
    return { y: yS, yTicks: ticks, x: xS }
  }, [series, band, zero, xDomain, H, W])

  const path = (pts: [number, number | null][]) => {
    let d = ''
    let pen = false
    for (const [px, py] of pts) {
      if (py == null) {
        pen = false
        continue
      }
      d += `${pen ? 'L' : 'M'}${x(px).toFixed(1)},${y(py).toFixed(1)}`
      pen = true
    }
    return d
  }
  const bandPath = band
    ? `M${band.hi.map(([a, b]) => `${x(a).toFixed(1)},${y(b).toFixed(1)}`).join('L')}L${[...band.lo]
        .reverse()
        .map(([a, b]) => `${x(a).toFixed(1)},${y(b).toFixed(1)}`)
        .join('L')}Z`
    : ''

  const xs = useMemo(() => [...new Set(series.flatMap((s) => s.points.map((p) => p[0])))].sort((a, b) => a - b), [series])
  const onMove = (e: React.PointerEvent) => {
    const r = svgRef.current!.getBoundingClientRect()
    const vx = ((e.clientX - r.left) / r.width) * W
    const target = xDomain[0] + ((vx - PAD.l) / (W - PAD.l - PAD.r)) * (xDomain[1] - xDomain[0])
    let best = xs[0]
    for (const v of xs) if (Math.abs(v - target) < Math.abs(best - target)) best = v
    setHx(best)
  }
  const rows =
    hx == null
      ? []
      : [
          ...series
            .map((s) => ({ s, v: s.points.find((p) => p[0] === hx)?.[1] }))
            .filter((r): r is { s: Series; v: number } => r.v != null)
            .map((r) => ({ label: r.s.label, value: yFormat(r.v), color: r.s.color, dash: r.s.dash })),
          ...(extraRows?.(hx) ?? []).map((r) => ({ ...r, color: undefined as string | undefined, dash: undefined as string | undefined })),
        ]
  const leftPct = hx == null ? 0 : (x(hx) / W) * 100

  return (
    <div className="relative" ref={box}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-pan-y select-none"
        role="img"
        aria-label={`Chart, ${yUnit}`}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setHx(null)}
      >
        {yTicks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth="1" />
            <text x={PAD.l - 6} y={y(t)} dy="0.32em" textAnchor="end" className="num" fontSize="10.5" fill="var(--subtle)">
              {yFormat(t)}
            </text>
          </g>
        ))}
        {zero && <line x1={PAD.l} x2={W - PAD.r} y1={y(0)} y2={y(0)} stroke="var(--border-strong)" strokeWidth="1.25" />}
        {xTicks.map((t) => (
          <text key={t.label + t.x} x={x(t.x)} y={H - 8} textAnchor="middle" fontSize="10.5" fill="var(--subtle)">
            {t.label}
          </text>
        ))}
        {band && <path d={bandPath} fill="var(--muted)" opacity="0.16" />}
        {series.map((s) => (
          <path
            key={s.key}
            d={path(s.points)}
            fill="none"
            stroke={s.color}
            strokeWidth={s.width ?? 2}
            strokeDasharray={s.dash}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        {hx != null && (
          <g>
            <line x1={x(hx)} x2={x(hx)} y1={PAD.t} y2={H - PAD.b} stroke="var(--border-strong)" strokeWidth="1" />
            {series.map((s) => {
              const v = s.points.find((p) => p[0] === hx)?.[1]
              return v == null ? null : <circle key={s.key} cx={x(hx)} cy={y(v)} r="4" fill={s.color} stroke="var(--surface)" strokeWidth="2" />
            })}
          </g>
        )}
      </svg>
      {hx != null && rows.length > 0 && (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-40 rounded-md border border-line-strong bg-elev px-2.5 py-2 text-[12px] shadow-lg"
          style={leftPct > 60 ? { right: `${100 - leftPct + 2}%` } : { left: `${leftPct + 2}%` }}
        >
          <div className="mb-1 font-medium text-fg">{xLabel(hx)}</div>
          {rows.map((r) => (
            <div key={r.label} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-muted">
                {r.color && <Swatch color={r.color} dash={r.dash} />}
                {r.label}
              </span>
              <span className="num text-fg">{r.value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function Swatch({ color, dash, box }: { color: string; dash?: string; box?: boolean }) {
  if (box) return <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ background: color }} />
  return (
    <svg width="16" height="6" aria-hidden className="shrink-0">
      <line x1="1" x2="15" y1="3" y2="3" stroke={color} strokeWidth="2" strokeDasharray={dash} strokeLinecap="round" />
    </svg>
  )
}

export function Legend({ items }: { items: { label: string; color: string; dash?: string; box?: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <Swatch color={i.color} dash={i.dash} box={i.box} />
          {i.label}
        </span>
      ))}
    </div>
  )
}

/** Stacked monthly bars with a 2px surface gap between segments and a per-bar tooltip. */
export function StackedBars({
  rows,
  keys,
  height = 280,
  yFormat,
  xLabel,
  tickEvery = 3,
}: {
  rows: { x: string; values: Record<string, number> }[]
  keys: { key: string; label: string; color: string }[]
  height?: number
  yFormat: (n: number) => string
  xLabel: (x: string) => string
  tickEvery?: number
}) {
  const [box, W] = useWidth()
  const H = W < 520 ? Math.round(height * 0.8) : height
  const [hi, setHi] = useState<number | null>(null)
  const max = Math.max(...rows.map((r) => keys.reduce((a, k) => a + (r.values[k.key] ?? 0), 0)))
  const ticks = niceTicks(0, max * 1.05)
  const top = ticks.at(-1)!
  const y = (v: number) => PAD.t + (1 - v / top) * (H - PAD.t - PAD.b)
  const slot = (W - PAD.l - PAD.r) / rows.length
  const bw = Math.max(2, slot - 2)
  return (
    <div className="relative" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full select-none" role="img" aria-label="Stacked bar chart" onPointerLeave={() => setHi(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--border)" />
            <text x={PAD.l - 6} y={y(t)} dy="0.32em" textAnchor="end" className="num" fontSize="10.5" fill="var(--subtle)">
              {yFormat(t)}
            </text>
          </g>
        ))}
        {rows.map((r, i) => {
          let acc = 0
          const x0 = PAD.l + i * slot + (slot - bw) / 2
          return (
            <g key={r.x} onPointerEnter={() => setHi(i)} onPointerDown={() => setHi(i)} opacity={hi == null || hi === i ? 1 : 0.55}>
              <rect x={PAD.l + i * slot} y={PAD.t} width={slot} height={H - PAD.t - PAD.b} fill="transparent" />
              {keys.map((k) => {
                const v = r.values[k.key] ?? 0
                if (v <= 0) return null
                const yTop = y(acc + v)
                const h = y(acc) - yTop
                acc += v
                return <rect key={k.key} x={x0} y={yTop} width={bw} height={Math.max(0, h - 2)} rx="1.5" fill={k.color} />
              })}
              {i % tickEvery === 0 && (
                <text x={x0 + bw / 2} y={H - 8} textAnchor="middle" fontSize="10.5" fill="var(--subtle)">
                  {xLabel(r.x)}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      {hi != null && (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-40 rounded-md border border-line-strong bg-elev px-2.5 py-2 text-[12px] shadow-lg"
          style={hi / rows.length > 0.6 ? { right: `${(1 - hi / rows.length) * 100 + 2}%` } : { left: `${(hi / rows.length) * 100 + 4}%` }}
        >
          <div className="mb-1 font-medium text-fg">{xLabel(rows[hi].x)}</div>
          {[...keys].reverse().map((k) => (
            <div key={k.key} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-muted">
                <Swatch color={k.color} box />
                {k.label}
              </span>
              <span className="num text-fg">{yFormat(rows[hi].values[k.key] ?? 0)}</span>
            </div>
          ))}
          <div className="mt-1 flex justify-between gap-3 border-t border-line pt-1">
            <span className="text-muted">Total</span>
            <span className="num text-fg">{yFormat(keys.reduce((a, k) => a + (rows[hi].values[k.key] ?? 0), 0))}</span>
          </div>
        </div>
      )}
    </div>
  )
}

/** Chart card: takeaway title, units, as-of date and source line (spec rule for every chart). */
export function ChartCard({ title, units, asOf, source, children, footer }: { title: ReactNode; units: string; asOf: string; source: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <section className="rounded-md border border-line bg-surface p-4 md:p-5">
      <h2 className="text-[15px] font-semibold leading-snug text-fg md:text-[16px]">{title}</h2>
      <p className="mt-0.5 text-[12px] text-subtle">
        {units} · as of {asOf}
      </p>
      <div className="mt-3">{children}</div>
      {footer}
      <p className="mt-3 text-[11px] leading-snug text-subtle">Source: {source}</p>
    </section>
  )
}

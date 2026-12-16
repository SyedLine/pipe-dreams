import { useEffect, useMemo, useRef, useState } from 'react'
import DrawerContent from './components/Drawer'
import AppFooter, { SourceList } from './components/Footer'
import { Delta, Money } from './components/ui'
import { loadData, type Data } from './data'
import { tabHref, useMapLayers, useMedia, usePathTab, useTheme } from './hooks'
import { bestLane, breakevens, computeAll, defaultInputs, ranked, type Inputs } from './netback'
import type { LaneId } from './lanes'
import { matchPreset, PRESETS, type PresetId } from './presets'
import MapTab from './tabs/MapTab'
import NetbacksTab from './tabs/NetbacksTab'
import RankingsTab from './tabs/RankingsTab'
import EgressTab from './tabs/EgressTab'
import FeedbackDialog from './components/Feedback'
import MethodTab from './tabs/MethodTab'
import OutlookTab from './tabs/OutlookTab'
import MarketsTab from './tabs/MarketsTab'
import { computeArb, defaultArbInputs, loadNgl, sbbl, type ArbInputs, type NglData } from './ngl/data'
import NglDrawer from './ngl/NglDrawer'
import NglMapTab from './ngl/NglMapTab'
import ArbTab from './ngl/ArbTab'
import BalanceTab from './ngl/BalanceTab'
import ExportsTab from './ngl/ExportsTab'
import NglMethodTab from './ngl/NglMethodTab'
import DriversTab from './ngl/DriversTab'
import WorldTab from './ngl/WorldTab'
import { NglSourceList } from './ngl/sources'

const CRUDE_TABS = ['map', 'netbacks', 'rankings', 'demand', 'egress', 'outlook', 'method'] as const
const NGL_TABS = ['ngl', 'ngl-arb', 'ngl-balance', 'ngl-drivers', 'ngl-world', 'ngl-exports', 'ngl-method'] as const
const TABS = [...CRUDE_TABS, ...NGL_TABS] as const
type Tab = (typeof TABS)[number]
type Desk = 'crude' | 'ngl'
const deskOf = (t: Tab): Desk => (t.startsWith('ngl') ? 'ngl' : 'crude')
const TAB_LABEL: Record<Tab, string> = {
  map: 'Map',
  netbacks: 'Netbacks',
  rankings: 'Rankings',
  demand: 'Demand',
  egress: 'Egress',
  outlook: 'Outlook',
  method: 'Method',
  ngl: 'Map',
  'ngl-arb': 'Arb',
  'ngl-balance': 'Balance',
  'ngl-drivers': 'Drivers',
  'ngl-world': 'World',
  'ngl-exports': 'Exports',
  'ngl-method': 'Method',
}

export default function App() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    loadData().then(setData, (e) => setError(String(e)))
  }, [])
  if (error) return <div className="grid h-full place-items-center p-6 text-center text-sm text-muted">Couldn&rsquo;t load data: {error}</div>
  if (!data) return <div className="grid h-full place-items-center text-sm text-subtle">Loading…</div>
  return <Shell data={data} />
}

function Icon({ d, size = 18 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  )
}
const SUN = 'M12 4V2m0 20v-2m8-8h2M2 12h2m13.66-5.66 1.41-1.41M4.93 19.07l1.41-1.41m0-11.32L4.93 4.93m14.14 14.14-1.41-1.41M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z'
const MOON = 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z'
const SLIDERS = 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M14 4v4M8 10v4M16 16v4'
const CLOSE = 'M6 6l12 12M18 6L6 18'

function Shell({ data }: { data: Data }) {
  const [theme, toggleTheme] = useTheme()
  const [tab, setTab] = usePathTab(TABS, 'map')
  const [mapLayers, toggleMapLayer] = useMapLayers()
  const defaults = useMemo(() => defaultInputs(data), [data])
  const [inputs, setInputs] = useState<Inputs>(defaults)
  const isPhone = useMedia('(max-width: 767px)')
  const isWide = useMedia('(min-width: 1024px)')
  const isTouch = useMedia('(hover: none)')
  const [drawerOpen, setDrawerOpen] = useState(isWide)
  const [sourcesOpen, setSourcesOpen] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const desk = deskOf(tab)
  // NGL desk data loads the first time the desk is opened
  const [ngl, setNgl] = useState<NglData | null>(null)
  const [nglError, setNglError] = useState<string | null>(null)
  const [nglInputs, setNglInputs] = useState<ArbInputs | null>(null)
  useEffect(() => {
    if (desk !== 'ngl' || ngl || nglError) return
    loadNgl().then(
      (d) => {
        setNgl(d)
        setNglInputs(defaultArbInputs(d))
      },
      (e) => setNglError(String(e)),
    )
  }, [desk, ngl, nglError])
  const nglDefaults = useMemo(() => (ngl ? defaultArbInputs(ngl) : null), [ngl])
  const nglArb = useMemo(() => (nglInputs ? computeArb(nglInputs) : null), [nglInputs])
  // Remember the last tab on each desk so the toggle returns you there
  const lastTab = useRef<Record<Desk, Tab>>({ crude: 'map', ngl: 'ngl' })
  useEffect(() => {
    lastTab.current[desk] = tab
  }, [desk, tab])
  const switchDesk = (to: Desk) => to !== desk && setTab(lastTab.current[to])

  const results = useMemo(() => computeAll(data, inputs), [data, inputs])
  const best = bestLane(results)
  const { pipeParity, railParity } = breakevens(results, inputs)
  const preset = matchPreset(data, inputs)
  const applyPreset = (id: PresetId) => setInputs(PRESETS.find((p) => p.id === id)!.apply(data))
  const bestR = results[best]
  // Today's ranking: the reference for ▲▼ rank moves and $ deltas
  const todayRank = useMemo(() => {
    const out: Partial<Record<LaneId, number>> = {}
    ranked(computeAll(data, defaults)).forEach((r, i) => (out[r.lane.id] = i + 1))
    return out
  }, [data, defaults])

  // Drawer: docked column on wide screens, overlay at tablet size, bottom sheet on phones.
  useEffect(() => setDrawerOpen(isWide), [isWide])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setSourcesOpen(false)
      setFeedbackOpen(false)
      if (!isWide) setDrawerOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isWide])

  const drawer =
    desk === 'ngl' ? (
      ngl && nglInputs && nglDefaults ? (
        <NglDrawer d={ngl} inputs={nglInputs} defaults={nglDefaults} setInputs={(fn) => setNglInputs((i) => (i ? fn(i) : i))} />
      ) : (
        <p className="text-[13px] text-subtle">Loading NGL inputs…</p>
      )
    ) : (
    <DrawerContent
      data={data}
      inputs={inputs}
      defaults={defaults}
      setInputs={setInputs}
      preset={preset}
      applyPreset={applyPreset}
      pipeParity={pipeParity}
      railParity={railParity}
    />
    )

  const deskToggle = (
    <div role="group" aria-label="Desk" className="flex shrink-0 rounded-md border border-line p-0.5 text-[12px]">
      {(['crude', 'ngl'] as const).map((k) => (
        <a
          key={k}
          href={tabHref(k === 'crude' ? 'map' : 'ngl', 'map')}
          aria-pressed={desk === k}
          onClick={(e) => {
            e.preventDefault()
            switchDesk(k)
          }}
          className={`rounded px-2.5 py-1 font-semibold ${desk === k ? 'bg-accent text-on-accent' : 'text-muted hover:text-fg'}`}
        >
          {k === 'crude' ? 'Crude' : 'NGL'}
        </a>
      ))}
    </div>
  )

  const tabsNav = (
    <nav aria-label="Views" className="no-scrollbar -mx-1 flex overflow-x-auto px-1 max-md:[mask-image:linear-gradient(to_right,#000_85%,transparent)]">
      <div role="tablist" className="flex gap-1">
        {(desk === 'ngl' ? NGL_TABS : CRUDE_TABS).map((t) => (
          <a
            key={t}
            href={tabHref(t, 'map')}
            role="tab"
            aria-selected={tab === t}
            onClick={(e) => {
              e.preventDefault()
              setTab(t)
            }}
            className={`whitespace-nowrap border-b-2 px-3 py-2 text-[13px] font-medium transition-colors ${
              tab === t ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg'
            }`}
          >
            {TAB_LABEL[t]}
          </a>
        ))}
      </div>
    </nav>
  )

  const iconBtn = 'grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-fg'

  return (
    <div className="flex h-dvh flex-col bg-bg pt-[env(safe-area-inset-top)]">
      {/* ── Top bar ── */}
      <header className="z-30 border-b border-line bg-surface">
        <div className="flex h-12 items-center gap-2 px-3 md:h-14 md:px-4">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            {!isPhone && (
              <button type="button" onClick={() => setDrawerOpen((o) => !o)} aria-label="Toggle inputs" aria-expanded={drawerOpen} className={iconBtn}>
                <Icon d={SLIDERS} />
              </button>
            )}
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-[16px] font-bold uppercase tracking-[0.06em] text-accent">Pipe Dreams</span>
              <span className="hidden truncate text-[11px] text-muted xl:block">Western Canadian egress and export netbacks: crude and NGL</span>
            </span>

          </div>
          {!isPhone && (
            <div className="flex shrink-0 items-center justify-center gap-3">
              {deskToggle}
              {tabsNav}
            </div>
          )}
          <div className="flex flex-1 items-center justify-end gap-1">
            {isPhone && (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[12px] font-semibold text-on-accent"
              >
                <Icon d={SLIDERS} size={14} /> Inputs
              </button>
            )}
            <button type="button" onClick={toggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} className={iconBtn}>
              <Icon d={theme === 'dark' ? SUN : MOON} />
            </button>
            <button type="button" onClick={() => setSourcesOpen(true)} className="rounded-lg px-2 py-1.5 text-[13px] font-medium text-muted hover:bg-sunken hover:text-fg md:px-3">
              Sources
            </button>
          </div>
        </div>
        {isPhone && (
          <div className="flex items-center gap-2 px-2 pb-1">
            {deskToggle}
            <div className="min-w-0 flex-1">{tabsNav}</div>
          </div>
        )}
      </header>

      {/* Answer strip: the one line the whole app exists to answer */}
      <div className="truncate border-b border-line bg-surface px-3 py-1.5 text-[12.5px] text-muted md:px-4 md:py-2 md:text-[13px]">
        {desk === 'ngl' ? (
          nglArb ? (
            <>
              {isPhone ? 'Best export route: ' : 'Best propane export route now: '}
              <span className="font-semibold text-fg">{nglArb.winner === 'west_coast' ? 'Canadian West Coast' : 'US Gulf Coast'}</span> to Japan,{' '}
              <span className="num font-semibold text-accent">{sbbl(Math.max(nglArb.west.spread, nglArb.gulf.spread))}/bbl</span> vs home market
              {!isPhone && (
                <span className="text-subtle">
                  {' '}
                  · other route <span className="num">{sbbl(Math.min(nglArb.west.spread, nglArb.gulf.spread))}</span>
                </span>
              )}
            </>
          ) : (
            <span className="text-subtle">{nglError ? `Couldn’t load NGL data: ${nglError}` : 'Loading NGL desk…'}</span>
          )
        ) : isPhone ? (
          <>
            Best: <span className="font-semibold text-fg">{bestR.lane.short}</span>{' '}
            <Money value={bestR.best.netback} className="font-semibold text-accent" />{' '}
            <Delta value={bestR.best.uplift} /> vs Hardisty
          </>
        ) : (
        <>
        Best now: <span className="font-semibold text-fg">{bestR.lane.name}</span>
        {bestR.dests.length > 1 && <> ({bestR.best.dest.name})</>} at{' '}
        <Money value={bestR.best.netback} className="font-semibold text-accent" extra="Best netback to Hardisty, US$/bbl" tipPos="below" />
        /bbl, <Delta value={bestR.best.uplift} extra="vs selling WCS at Hardisty (WTI − diff)" tipPos="below" /> vs Hardisty
        </>
        )}
      </div>

      {/* ── Body: drawer + view ── */}
      <div className="relative flex min-h-0 flex-1">
        {!isPhone && drawerOpen && (
          <aside
            aria-label="Inputs"
            className={`z-20 w-[320px] shrink-0 overflow-y-auto border-r border-line bg-surface p-5 ${isWide ? '' : 'absolute inset-y-0 left-0 shadow-2xl'}`}
          >
            {drawer}
          </aside>
        )}
        <main className="relative min-w-0 flex-1">
          {tab === 'map' && (
            <MapTab data={data} theme={theme} results={results} todayRank={todayRank} best={best} inputs={inputs} setInputs={setInputs} isTouch={isTouch} isPhone={isPhone} layers={mapLayers} toggleLayer={toggleMapLayer} />
          )}
          {tab === 'netbacks' && <NetbacksTab results={results} inputs={inputs} theme={theme} />}
          {tab === 'rankings' && <RankingsTab data={data} results={results} theme={theme} />}
          {tab === 'egress' && <EgressTab data={data} theme={theme} inputs={inputs} pipeParity={pipeParity} railParity={railParity} />}
          {tab === 'demand' && <MarketsTab data={data} theme={theme} results={results} />}
          {tab === 'outlook' && <OutlookTab data={data} theme={theme} />}
          {tab === 'method' && <MethodTab data={data} inputs={inputs} bestR={bestR} />}
          {desk === 'ngl' &&
            (ngl && nglArb && nglInputs ? (
              <>
                {tab === 'ngl' && <NglMapTab d={ngl} theme={theme} arb={nglArb} isPhone={isPhone} />}
                {tab === 'ngl-arb' && <ArbTab d={ngl} theme={theme} arb={nglArb} />}
                {tab === 'ngl-balance' && <BalanceTab d={ngl} theme={theme} />}
                {tab === 'ngl-drivers' && <DriversTab d={ngl} theme={theme} inputs={nglInputs} />}
                {tab === 'ngl-world' && <WorldTab d={ngl} theme={theme} />}
                {tab === 'ngl-exports' && <ExportsTab d={ngl} theme={theme} />}
                {tab === 'ngl-method' && <NglMethodTab d={ngl} arb={nglArb} inputs={nglInputs} />}
              </>
            ) : (
              <div className="grid h-full place-items-center p-6 text-center text-sm text-subtle">{nglError ? `Couldn’t load NGL data: ${nglError}` : 'Loading…'}</div>
            ))}
        </main>

        {/* Phone: inputs as a bottom sheet (opened from the top-bar button) */}
        {isPhone && drawerOpen && (
          <>
            <div className="absolute inset-0 z-40 bg-scrim" onClick={() => setDrawerOpen(false)} />
            <section aria-label="Inputs" className="absolute inset-x-0 bottom-0 z-50 flex max-h-[85%] flex-col rounded-t-2xl border-t border-line bg-surface">
              <span className="mx-auto mt-2.5 h-1 w-9 rounded-full bg-line-strong" aria-hidden />
              <div className="flex items-center justify-between px-5 pb-1 pt-1">
                <h2 className="text-[15px] font-semibold">Inputs</h2>
                <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close inputs" className={iconBtn}>
                  <Icon d={CLOSE} />
                </button>
              </div>
              <div className="overflow-y-auto px-5 pb-5">{drawer}</div>
            </section>
          </>
        )}
      </div>

      <AppFooter onFeedback={() => setFeedbackOpen(true)} />
      {feedbackOpen && <FeedbackDialog onClose={() => setFeedbackOpen(false)} />}

      {/* Sources sheet */}
      {sourcesOpen && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-scrim md:items-center" onClick={() => setSourcesOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Sources"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85dvh] w-full overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 md:max-w-lg md:rounded-2xl"
          >
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-[17px] font-semibold">Sources &amp; as-of dates</h2>
              <button type="button" onClick={() => setSourcesOpen(false)} aria-label="Close sources" className={iconBtn}>
                <Icon d={CLOSE} />
              </button>
            </div>
            {desk === 'ngl' && ngl ? <NglSourceList d={ngl} /> : <SourceList data={data} />}
          </div>
        </div>
      )}
    </div>
  )
}

import { header, Slider } from '../components/ui'
import { ASSUME, fmtMonth, src, type ArbInputs, type ArbKey, type NglData } from './data'

interface Props {
  d: NglData
  inputs: ArbInputs
  defaults: ArbInputs
  setInputs: (fn: (i: ArbInputs) => ArbInputs) => void
}

type Preset = 'today' | 'freight-2025'
const usdT = (n: number) => `$${n.toFixed(0)}/t`
const cg = (n: number) => `${n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}¢/gal`
const ub = (n: number) => `$${n.toFixed(2)}/bbl`

export default function NglDrawer({ d, inputs, defaults, setInputs }: Props) {
  const a = d.content.assumptions.arb
  const set = (k: keyof ArbInputs) => (v: number) => setInputs((i) => ({ ...i, [k]: v }))
  const tip = (k: ArbKey) => src(`${ASSUME}: ${a[k].label}`, a[k].source ?? 'Assumption', a[k].as_of ?? '')
  // 2025 freight: Clarksons 2025 average for the Gulf; Prince Rupert keeps today's ratio
  const ratio = defaults.freight_prince_rupert_japan_usd_t / defaults.freight_usgc_japan_usd_t
  const presets: { id: Preset; label: string; apply: () => ArbInputs; blurb: string }[] = [
    { id: 'today', label: 'Today', apply: () => defaults, blurb: 'Latest CP and Mont Belvieu with current freight.' },
    {
      id: 'freight-2025',
      label: '2025 freight',
      apply: () => ({ ...defaults, freight_usgc_japan_usd_t: 119, freight_prince_rupert_japan_usd_t: Math.round(119 * ratio) }),
      blurb: 'Today’s prices with VLGC freight at its 2025 average ($119/t US Gulf to Japan, Clarksons).',
    },
  ]
  const active = presets.find((p) => {
    const v = p.apply()
    return (Object.keys(v) as (keyof ArbInputs)[]).every((k) => Math.abs(v[k] - inputs[k]) < 0.01)
  })

  return (
    <div className="space-y-6">
      <section>
        <div className="flex items-center justify-between">
          <h2 className={header}>Scenario</h2>
          <button type="button" onClick={() => setInputs(() => defaults)} disabled={active?.id === 'today'} className="text-[12px] text-accent disabled:text-subtle">
            Reset
          </button>
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={active?.id === p.id}
              onClick={() => setInputs(() => p.apply())}
              className={`rounded-md border px-2.5 py-1.5 text-left text-[12px] font-medium ${
                active?.id === p.id ? 'border-accent bg-accent-soft text-accent' : 'border-line text-fg hover:bg-sunken'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <p className="mt-2 min-h-8 text-[12px] leading-snug text-muted">{active ? active.blurb : 'Custom: you’ve moved a slider.'}</p>
      </section>

      <section className="space-y-5">
        <h2 className={header}>Prices</h2>
        <Slider
          label="Asian propane price (Saudi CP)"
          value={inputs.cp_usd_t}
          min={300}
          max={1100}
          step={5}
          format={usdT}
          onChange={set('cp_usd_t')}
          defaultValue={defaults.cp_usd_t}
          source={src(`Saudi Aramco propane CP, ${fmtMonth(d.arb.latest.cp_month)} (public announcement)`, 'Aramco via public news reports', d.arb.latest.cp_month)}
        />
        <Slider label="Delivered premium over CP" value={inputs.asian_premium_usd_t} min={-100} max={200} step={5} format={usdT} onChange={set('asian_premium_usd_t')} defaultValue={defaults.asian_premium_usd_t} source={tip('asian_premium_usd_t')} />
        <Slider
          label="Mont Belvieu propane"
          value={inputs.belvieu_cpg}
          min={30}
          max={180}
          step={0.5}
          format={cg}
          onChange={set('belvieu_cpg')}
          defaultValue={defaults.belvieu_cpg}
          source={src('Mont Belvieu, TX propane spot FOB', 'U.S. EIA (EER_EPLLPA_PF4_Y44MB_DPG)', d.arb.latest.belvieu_date)}
        />
        <Slider label="Conway vs Mont Belvieu" value={inputs.conway_vs_belvieu_cpg} min={-40} max={20} step={0.5} format={cg} onChange={set('conway_vs_belvieu_cpg')} defaultValue={defaults.conway_vs_belvieu_cpg} source={tip('conway_vs_belvieu_cpg')} />
      </section>

      <section className="space-y-5">
        <div>
          <h2 className={header}>Freight, fees, rail</h2>
          <p className="mt-1 text-[12px] leading-snug text-muted">{ASSUME}. Hover a value for its basis.</p>
        </div>
        <Slider label="Freight US Gulf to Japan" value={inputs.freight_usgc_japan_usd_t} min={40} max={450} step={1} format={usdT} onChange={set('freight_usgc_japan_usd_t')} defaultValue={defaults.freight_usgc_japan_usd_t} source={tip('freight_usgc_japan_usd_t')} />
        <Slider label="Panama Canal toll" value={inputs.panama_toll_usd_t} min={0} max={30} step={0.5} format={usdT} onChange={set('panama_toll_usd_t')} defaultValue={defaults.panama_toll_usd_t} source={tip('panama_toll_usd_t')} />
        <Slider label="Panama slot-auction premium" value={inputs.panama_auction_usd_t} min={0} max={130} step={1} format={usdT} onChange={set('panama_auction_usd_t')} defaultValue={defaults.panama_auction_usd_t} source={tip('panama_auction_usd_t')} />
        <Slider label="Freight Prince Rupert to Japan" value={inputs.freight_prince_rupert_japan_usd_t} min={15} max={250} step={1} format={usdT} onChange={set('freight_prince_rupert_japan_usd_t')} defaultValue={defaults.freight_prince_rupert_japan_usd_t} source={tip('freight_prince_rupert_japan_usd_t')} />
        <Slider label="US Gulf terminal fee" value={inputs.us_terminal_fee_cpg} min={0} max={50} step={0.5} format={cg} onChange={set('us_terminal_fee_cpg')} defaultValue={defaults.us_terminal_fee_cpg} source={tip('us_terminal_fee_cpg')} />
        <Slider label="Canadian terminal fee" value={inputs.ca_terminal_fee_cpg} min={0} max={40} step={0.5} format={cg} onChange={set('ca_terminal_fee_cpg')} defaultValue={defaults.ca_terminal_fee_cpg} source={tip('ca_terminal_fee_cpg')} />
        <Slider label="Rail Edmonton to coast" value={inputs.rail_edmonton_coast_usd_bbl} min={1} max={12} step={0.05} format={ub} onChange={set('rail_edmonton_coast_usd_bbl')} defaultValue={defaults.rail_edmonton_coast_usd_bbl} source={tip('rail_edmonton_coast_usd_bbl')} />
        <Slider label="Rail Edmonton to Conway" value={inputs.rail_edmonton_conway_usd_bbl} min={2} max={15} step={0.05} format={ub} onChange={set('rail_edmonton_conway_usd_bbl')} defaultValue={defaults.rail_edmonton_conway_usd_bbl} source={tip('rail_edmonton_conway_usd_bbl')} />
      </section>
    </div>
  )
}

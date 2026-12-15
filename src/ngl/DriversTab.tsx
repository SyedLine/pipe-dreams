import type { ReactNode } from 'react'
import { header } from '../components/ui'
import type { Theme } from '../hooks'
import { ChartCard, Legend, LineChart } from './charts'
import { fmtDate, fmtMonth, type ArbInputs, type Fact, type NglData } from './data'
import { PAL } from './palette'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const signed = (n: number, dp = 1) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(dp)}`

function Facts({ items }: { items: Fact[] }) {
  return (
    <ul className="mt-3 space-y-1.5 text-[12.5px] text-muted">
      {items.map((f) => (
        <li key={f.text} className="flex gap-2">
          {f.date ? <span className="num w-16 shrink-0 text-subtle">{f.date.length > 4 ? fmtMonth(f.date) : f.date}</span> : <span aria-hidden className="text-subtle">•</span>}
          <span>
            {f.text} <span className="text-subtle">({f.source})</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

function Stat({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <div className="rounded-md bg-sunken px-3 py-2">
      <div className="text-[11px] uppercase tracking-wide text-subtle">{label}</div>
      <div className="num mt-0.5 text-[17px] font-semibold text-fg">{value}</div>
      {note && <div className="text-[11.5px] text-muted">{note}</div>}
    </div>
  )
}

export default function DriversTab({ d, theme, inputs }: { d: NglData; theme: Theme; inputs: ArbInputs }) {
  const c = PAL[theme]
  const p = d.projection
  const wx = p.weather
  const dr = d.drivers
  const start = new Date(`${p.season_start}T00:00:00Z`)
  const weekDate = (w: number) => new Date(start.getTime() + w * 7 * 86_400_000)
  const monthTicks = (weeks: number[], every = 1) =>
    weeks
      .filter((w) => weekDate(w).getUTCDate() <= 7 && weekDate(w).getUTCMonth() % every === 0)
      .map((w) => ({ x: w, label: MON[weekDate(w).getUTCMonth()] }))

  // Weather: this season's weekly HDD vs normal, then the normal for the rest of winter
  const wxWeeks = [...wx.weekly.map((x) => x.week), ...wx.normal_rest.map((x) => x.week)]
  const stdPct = wx.season_to_date.pct_vs_normal ?? 0

  // Crop drying
  const cd = dr.crop_drying
  const thisHarvest = cd.harvest.at(-1)!
  const cdWeeks = cd.band.map((b) => b.week)

  // Middle East premium
  const me = dr.mideast.monthly
  const meLast = [...me].reverse().find((x) => x.premium_usd_t != null)!
  const me2025 = me.filter((x) => x.month.startsWith('2025') && x.premium_usd_t != null)
  const avg2025 = me2025.reduce((a, x) => a + (x.premium_usd_t ?? 0), 0) / (me2025.length || 1)

  // Canada
  const ca = dr.canada

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 md:px-6">
        <header>
          <h1 className={header}>Drivers</h1>
          <p className="mt-1 max-w-2xl text-[13px] text-muted">
            What moves the propane balance and the export arb this winter, each with the data behind it: weather, crop drying, Middle East supply,
            the Panama Canal and Canadian gas production.
          </p>
        </header>

        {/* Weather */}
        <ChartCard
          title={
            <>
              Weather: the heating season so far is {Math.abs(stdPct).toFixed(0)}% {stdPct < 0 ? 'milder' : 'colder'} than normal; each extra degree day adds
              about {wx.b_kbd_per_hdd.toFixed(1)} kb/d of US propane demand that week.
            </>
          }
          units="Heating degree days per week (°F), households heating with propane"
          asOf={wx.season_to_date.to ? fmtDate(wx.season_to_date.to) : fmtDate(p.as_of)}
          source={`NOAA Climate Prediction Center, daily degree days weighted by households heating with bottled/tank LP gas (CONUS), summed to EIA weeks. Normal = ${wx.normal_seasons} average. Sensitivity: regression of weekly product supplied on degree days, Oct to Mar, ${wx.seasons} (2-week averages, linear trend), R² ${wx.r2.toFixed(2)}, n = ${wx.n}.`}
          footer={
            <div className="mt-3 space-y-3">
              <Legend
                items={[
                  { label: 'This season', color: c.accent },
                  { label: `Normal (${wx.normal_seasons})`, color: c.muted, dash: '2 4' },
                ]}
              />
              <div className="grid gap-2 sm:grid-cols-3">
                <Stat label="Season to date" value={`${wx.season_to_date.hdd.toLocaleString()} HDD`} note={`vs ${wx.season_to_date.normal.toLocaleString()} normal (${signed(stdPct, 0)}%)`} />
                <Stat label="Demand sensitivity" value={`${wx.b_kbd_per_hdd.toFixed(1)} kb/d`} note="per extra weekly degree day" />
                <Stat label="Structural trend" value={`${signed(wx.trend_kbd_per_year, 0)} kb/d/yr`} note="winter demand at normal weather" />
              </div>
              <p className="text-[12.5px] text-muted">
                Rest of winter at normal weather: {wx.rest_of_winter_normal_hdd.toLocaleString()} degree days. Across the last {wx.winters.length} winters the
                same weeks ran from {signed((Math.min(...wx.winters.map((w) => w.ratio)) - 1) * 100, 0)}% to{' '}
                {signed((Math.max(...wx.winters.map((w) => w.ratio)) - 1) * 100, 0)}% of normal, worth{' '}
                {signed(p.scenarios.loose.weather_mmb)} to {signed(p.scenarios.tight.weather_mmb)} million bbl at the end of March. Weather is a smaller
                swing than exports ({signed(p.scenarios.tight.exports_mmb)} million bbl for a 5% change), which is why both shape the Tight and Loose cases.
              </p>
            </div>
          }
        >
          <LineChart
            series={[
              { key: 'n', label: 'Normal', color: c.muted, dash: '2 4', width: 1.5, points: [...wx.weekly.map((x) => [x.week, x.normal] as [number, number]), ...wx.normal_rest.map((x) => [x.week, x.normal] as [number, number])] },
              { key: 'h', label: 'This season', color: c.accent, width: 2.5, points: wx.weekly.map((x) => [x.week, x.hdd]) },
            ]}
            xDomain={[Math.min(...wxWeeks), Math.max(...wxWeeks)]}
            xTicks={monthTicks(wxWeeks)}
            xLabel={(w) => `Week ending ${fmtDate(weekDate(w).toISOString())}`}
            yFormat={(n) => n.toFixed(0)}
            yUnit="degree days"
            height={240}
          />
        </ChartCard>

        {/* Crop drying */}
        <ChartCard
          title={
            <>
              Crop drying: Midwest propane stocks {thisHarvest.change_mmb < 0 ? 'fell' : 'rose'} {Math.abs(thisHarvest.change_mmb).toFixed(1)} million bbl through
              harvest, against an average {(cd.prior_avg_change_mmb ?? 0) >= 0 ? 'build' : 'draw'} of {Math.abs(cd.prior_avg_change_mmb ?? 0).toFixed(1)}.
            </>
          }
          units="Midwest (PADD 2) propane/propylene stocks, million barrels, weekly"
          asOf={fmtDate(cd.current.at(-1)!.date)}
          source={`${cd.source}. Harvest window ${fmtDate(thisHarvest.start)} to ${fmtDate(thisHarvest.end)}; band = prior 5 seasons.`}
          footer={
            <div className="mt-3 space-y-2">
              <Legend
                items={[
                  { label: 'This season', color: c.accent },
                  { label: '5-year average', color: c.muted, dash: '2 4' },
                  { label: '5-year range', color: c.band, box: true },
                ]}
              />
              <p className="text-[12.5px] text-muted">
                Corn is dried with propane in October and November, so a wet, late harvest pulls Midwest stocks down before winter starts. Stocks are
                a combined signal (drying demand, early heating, rail and pipeline inflows), so this reads as consistent with strong drying demand, not
                proof of it. Change through harvest by season:{' '}
                {cd.harvest.map((h) => `${h.season} ${signed(h.change_mmb)}`).join(', ')}.
              </p>
            </div>
          }
        >
          <LineChart
            series={[
              { key: 'avg', label: '5-year average', color: c.muted, dash: '2 4', width: 1.5, points: cd.band.map((b) => [b.week, b.avg]) },
              { key: 'cur', label: 'This season', color: c.accent, width: 2.5, points: cd.current.map((x) => [x.week, x.value]) },
            ]}
            band={{ lo: cd.band.map((b) => [b.week, b.min]), hi: cd.band.map((b) => [b.week, b.max]), label: '5-year range' }}
            xDomain={[0, Math.max(...cdWeeks)]}
            xTicks={monthTicks(cdWeeks, 2)}
            xLabel={(w) => `Week ending ${fmtDate(weekDate(w).toISOString())}`}
            yFormat={(n) => n.toFixed(0)}
            yUnit="million barrels"
            height={240}
          />
        </ChartCard>

        {/* Middle East */}
        <ChartCard
          title={
            <>
              Middle East supply: Asia pays ${meLast.premium_usd_t!.toFixed(0)}/t over Mont Belvieu ({fmtMonth(meLast.month)}), against ${avg2025.toFixed(0)}/t
              on average in 2025, as disruption around Hormuz pulls Asian buyers toward North America.
            </>
          }
          units="Saudi CP minus Mont Belvieu propane, US$ per tonne, monthly"
          asOf={fmtMonth(meLast.month)}
          source={dr.mideast.source + '. Events: as reported (see list).'}
          footer={
            <>
              <Legend items={[{ label: 'CP premium over Mont Belvieu', color: c.west }]} />
              <Facts items={dr.facts.mideast} />
            </>
          }
        >
          <LineChart
            series={[{ key: 'me', label: 'CP premium', color: c.west, points: me.map((x, i) => [i, x.premium_usd_t]) }]}
            xDomain={[0, me.length - 1]}
            xTicks={me.map((x, i) => ({ x: i, label: fmtMonth(x.month).replace(' 20', " '") })).filter((_, i) => i % 3 === 0)}
            xLabel={(i) => fmtMonth(me[i].month)}
            yFormat={(n) => `$${n.toFixed(0)}`}
            yUnit="US dollars per tonne"
            height={220}
            extraRows={(i) =>
              me[i].premium_usd_t == null
                ? [{ label: 'CP', value: 'pending' }]
                : [
                    { label: 'Saudi CP', value: `$${me[i].cp_usd_t}/t` },
                    { label: 'Mont Belvieu', value: `$${me[i].belvieu_usd_t?.toFixed(0)}/t` },
                  ]
            }
          />
        </ChartCard>

        {/* Panama */}
        <section className="rounded-md border border-line bg-surface p-4 md:p-5">
          <h2 className="text-[15px] font-semibold leading-snug text-fg md:text-[16px]">
            Panama: the canal adds ${(inputs.panama_toll_usd_t + inputs.panama_auction_usd_t).toFixed(1)}/t to the Gulf route today, on top of $
            {inputs.freight_usgc_japan_usd_t.toFixed(0)}/t freight; a record slot auction would add about $120/t more.
          </h2>
          <p className="mt-0.5 text-[12px] text-subtle">US$ per tonne · as of {fmtMonth(d.content.assumptions.arb.panama_auction_usd_t.as_of ?? '2026-09')}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <Stat label="Normal toll" value={`$${inputs.panama_toll_usd_t.toFixed(1)}/t`} note="about $455,000 per laden VLGC" />
            <Stat label="Slot auction" value={`$${inputs.panama_auction_usd_t.toFixed(0)}/t`} note="0 = booked slot; adjust in Inputs" />
            <Stat label="Freight benchmark" value={`$${inputs.freight_usgc_japan_usd_t.toFixed(0)}/t`} note="Houston to Chiba, before tolls" />
          </div>
          <Facts items={dr.facts.panama} />
          <p className="mt-3 text-[11px] leading-snug text-subtle">
            The Houston to Chiba freight benchmark is treated as excluding canal tolls and auction premiums (GoShips). Ships that skip Panama go via
            the Cape of Good Hope: about 45 days instead of 25.
          </p>
        </section>

        {/* Canadian gas */}
        <ChartCard
          title={
            <>
              Canadian gas production was {ca.gas_last.bcfd.toFixed(1)} Bcf/d in {fmtMonth(ca.gas_last.month)}
              {ca.gas_last.yoy_pct != null ? `, ${signed(ca.gas_last.yoy_pct)}% on a year earlier` : ''}; propane from gas plants was{' '}
              {ca.propane_last.kbd.toFixed(0)} kb/d{ca.propane_last.yoy_pct != null ? ` (${signed(ca.propane_last.yoy_pct)}%)` : ''}.
            </>
          }
          units="Marketable gas, billion cubic feet per day, monthly"
          asOf={fmtMonth(ca.gas_last.month)}
          source={`${ca.source}. Converted at 28.317 million m³ per Bcf. StatCan monthly data lags about three months.`}
          footer={
            <div className="mt-3 space-y-2">
              <Legend items={[{ label: 'Marketable gas production', color: c.gold }]} />
              <p className="text-[12.5px] text-muted">
                Montney gas growth is the source of Canadian propane supply growth. Gas output rising faster than propane from gas plants points to
                leaner gas or liquids held back at the plant; the West Coast terminals (RIPET, Watson Island, the REEF expansion) set how much of the
                growth reaches Asia instead of railing to the US.
              </p>
            </div>
          }
        >
          <LineChart
            series={[{ key: 'g', label: 'Gas production', color: c.gold, points: ca.gas.map((x, i) => [i, x.bcfd]) }]}
            xDomain={[0, ca.gas.length - 1]}
            xTicks={ca.gas.map((x, i) => ({ x: i, label: fmtMonth(x.month).replace(' 20', " '") })).filter((_, i) => i % 6 === 0)}
            xLabel={(i) => fmtMonth(ca.gas[i].month)}
            yFormat={(n) => n.toFixed(1)}
            yUnit="Bcf per day"
            height={220}
            extraRows={(i) => {
              const pr = ca.propane.find((x) => x.month === ca.gas[i].month)
              return pr ? [{ label: 'Propane from gas plants', value: `${pr.canada_kbd.toFixed(0)} kb/d` }] : []
            }}
          />
        </ChartCard>

        <section className="rounded-md border border-line bg-surface p-4 md:p-5">
          <h2 className="text-[15px] font-semibold text-fg">Also watching</h2>
          <Facts items={dr.facts.other} />
        </section>
        <p className="text-[12px] text-subtle">Drivers data built {fmtDate(dr.retrieved_at)}.</p>
      </div>
    </div>
  )
}

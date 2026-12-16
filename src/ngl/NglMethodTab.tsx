import type { ReactNode } from 'react'
import { header } from '../components/ui'
import { bbl, cpg, cpgToBbl, fmtDate, fmtMonth, tToBbl, type ArbInputs, type ArbResult, type NglData } from './data'

function Section({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group rounded-md border border-line bg-surface">
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-[14px] font-semibold text-fg md:px-5">
        {title}
        <span className="text-subtle transition-transform group-open:rotate-90" aria-hidden>
          ›
        </span>
      </summary>
      <div className="space-y-3 border-t border-line px-4 py-4 text-[13.5px] leading-relaxed text-muted md:px-5">{children}</div>
    </details>
  )
}

export default function NglMethodTab({ d, arb, inputs }: { d: NglData; arb: ArbResult; inputs: ArbInputs }) {
  const p = d.projection
  const a = d.content.assumptions
  const mc = p.method_comparison
  const asia = tToBbl(inputs.cp_usd_t + inputs.asian_premium_usd_t)
  const src = d.meta.sources
  const when = (f: string) => (src[f]?.updated_at ? fmtDate(src[f].updated_at!) : 'n/a')

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-6 md:px-6">
        <header>
          <h1 className={header}>Method</h1>
          <p className="mt-1 text-[13px] text-muted">
            How the NGL desk numbers are built, how well the projection has done, and where every input comes from. Public data only.
          </p>
        </header>

        <Section title="How the stock projection works" open>
          <p>Each week from now to the end of March the balance identity is rolled forward:</p>
          <p className="num rounded-md bg-sunken px-3 py-2 text-[12.5px] text-fg">stocks(t+1) = stocks(t) + 7 × (production + imports − exports − product supplied)</p>
          <p>
            Each future weekly flow is its 5-year average for that week of the season, plus today&rsquo;s deviation from normal (the last four weeks
            against the 5-year average for the same four weeks). That deviation fades by {Math.round((1 - p.anomaly_decay) * 100)}% a week, so
            about half of it is gone after three weeks. EIA&rsquo;s weekly balance closes to within a few thousand barrels a week, so the identity is
            safe to iterate.
          </p>
          <p>
            <strong className="text-fg">Weather.</strong> Demand sensitivity comes from a regression of weekly product supplied on NOAA heating degree
            days for households that heat with propane (October to March, {p.weather.seasons}, 2-week averages, linear trend): each extra degree day
            in a week adds about <span className="num text-fg">{p.weather.b_kbd_per_hdd.toFixed(1)} kb/d</span> of demand that week (R²{' '}
            {p.weather.r2.toFixed(2)}, n = {p.weather.n}). Base assumes normal weather ({p.weather.normal_seasons} average).
          </p>
          <p>
            <strong className="text-fg">Scenarios.</strong> Tight: {p.scenarios.tight.label.toLowerCase()}. Loose: {p.scenarios.loose.label.toLowerCase()}.
            At the end of March, weather moves stocks {p.scenarios.tight.weather_mmb.toFixed(1)} / +{p.scenarios.loose.weather_mmb.toFixed(1)} million bbl and
            exports {p.scenarios.tight.exports_mmb.toFixed(1)} / +{p.scenarios.loose.exports_mmb.toFixed(1)}: trade, not weather, is the bigger swing. Exports
            move only 5% because Gulf docks run near capacity. The 5-year band uses the {p.band_seasons} seasons (April to March).
          </p>
        </Section>

        <Section title="Back-test: how good is the projection?" open>
          <p>
            Run from the same week (early December) in each of the last three winters, using only data available at the time, the base case missed
            end-of-March stocks by {p.backtest_mean_abs_error_mmb?.toFixed(1)} million bbl on average.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-[13px]">
              <thead className="text-[11px] uppercase tracking-wide text-subtle">
                <tr>
                  <th className="py-1.5 text-left font-medium">Winter</th>
                  <th className="py-1.5 text-right font-medium">Start stocks</th>
                  <th className="py-1.5 text-right font-medium">Projected end Mar</th>
                  <th className="py-1.5 text-right font-medium">Actual</th>
                  <th className="py-1.5 text-right font-medium">Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {p.backtest.map((b) => (
                  <tr key={b.season}>
                    <td className="py-1.5">{b.season}</td>
                    <td className="num py-1.5 text-right text-fg">{b.start_stocks_mmb.toFixed(1)}</td>
                    <td className="num py-1.5 text-right text-fg">{b.projected_mmb.toFixed(1)}</td>
                    <td className="num py-1.5 text-right text-fg">{b.actual_mmb.toFixed(1)}</td>
                    <td className="num py-1.5 text-right text-fg">{`${b.error_mmb >= 0 ? '+' : '−'}${Math.abs(b.error_mmb).toFixed(1)}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            The largest miss, 2025/26, was a demand miss but not a weather miss. From early December to the end of March, product supplied ran about
            177 kb/d below its 5-year pattern even though degree days were close to normal; production and exports both ran about 400 kb/d above
            theirs and roughly cancelled out. The regression&rsquo;s trend term ({p.weather.trend_kbd_per_year.toFixed(0)} kb/d a year at normal weather)
            says winter demand has been sliding, and a 5-year average lags that.
          </p>
          <p>Three methods compared over five winters and four start dates each (early November, December, January and February):</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-[13px]">
              <thead className="text-[11px] uppercase tracking-wide text-subtle">
                <tr>
                  <th className="py-1.5 text-left font-medium">Method</th>
                  <th className="py-1.5 text-right font-medium">Runs</th>
                  <th className="py-1.5 text-right font-medium">Mean abs. error</th>
                  <th className="py-1.5 text-right font-medium">Bias</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(['anomaly', 'hindsight_weather', 'naive', 'ratio'] as const).map((k) => (
                  <tr key={k}>
                    <td className="py-1.5">{mc[k].label}</td>
                    <td className="num py-1.5 text-right text-fg">{mc[k].runs}</td>
                    <td className="num py-1.5 text-right text-fg">{mc[k].mae_mmb.toFixed(1)} MMbbl</td>
                    <td className="num py-1.5 text-right text-fg">{`${mc[k].bias_mmb >= 0 ? '+' : '−'}${Math.abs(mc[k].bias_mmb).toFixed(1)}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            The first draft (last four weeks × a seasonal ratio) compounded noise in four short-run averages and missed by{' '}
            {mc.ratio.mae_mmb.toFixed(1)} million bbl. The published method roughly matches the naive benchmark while keeping a flow balance, so a
            cold winter or an export outage can be modelled as a change to one flow. Telling it the actual weather afterwards only cuts the error to{' '}
            {mc.hindsight_weather.mae_mmb.toFixed(1)} million bbl: most forecast error comes from trade flows, not temperature.
          </p>
        </Section>

        <Section title="Export arb: formula and a worked example">
          <p>
            <strong className="text-fg">Route A, US Gulf to Japan.</strong> Netback at Mont Belvieu = Asian price − US terminal fee − freight (USGC to
            Japan) − Panama Canal toll − slot-auction premium. The freight benchmark is quoted before canal tolls, so the toll is a separate line.
            Spread = netback − Mont Belvieu spot.
          </p>
          <p>
            <strong className="text-fg">Route B, Canadian West Coast to Japan.</strong> Netback at Edmonton = Asian price − freight (Prince Rupert to
            Japan) − Canadian terminal fee − rail (Edmonton to coast). Spread = netback − (Conway − rail Edmonton to Conway), with Conway = Mont
            Belvieu + the Conway diff.
          </p>
          <p>Worked example with today&rsquo;s inputs:</p>
          <div className="num space-y-0.5 rounded-md bg-sunken px-3 py-2 text-[12.5px] text-fg">
            <div>
              Asian price: (${inputs.cp_usd_t} + ${inputs.asian_premium_usd_t})/t ÷ {a.conversions.bbl_per_tonne_propane} = {bbl(asia)}/bbl
            </div>
            <div>
              Route A: {bbl(asia)} − {inputs.us_terminal_fee_cpg}¢ × 0.42 − ${inputs.freight_usgc_japan_usd_t}/12.4 − $
              {(inputs.panama_toll_usd_t + inputs.panama_auction_usd_t).toFixed(1)}/12.4 = {bbl(arb.gulf.netback)}; minus
              Belvieu {inputs.belvieu_cpg}¢ × 0.42 = {bbl(cpgToBbl(inputs.belvieu_cpg))} → spread {bbl(arb.gulf.spread)}
            </div>
            <div>
              Route B: {bbl(asia)} − ${inputs.freight_prince_rupert_japan_usd_t}/12.4 − {inputs.ca_terminal_fee_cpg}¢ × 0.42 − $
              {inputs.rail_edmonton_coast_usd_bbl.toFixed(2)} = {bbl(arb.west.netback)}; home market {bbl(arb.west.domestic)} → spread{' '}
              {bbl(arb.west.spread)}
            </div>
            <div>
              {arb.winner === 'west_coast' ? 'West Coast' : 'Gulf'} wins by {bbl(arb.margin)}/bbl ({cpg(arb.margin)}/gal)
            </div>
          </div>
        </Section>

        <Section title="World balance: how the Asian buyers and the sellers are measured">
          <p>
            Each buyer&rsquo;s balance (China, Japan, Korea, India, plus the US) comes from its own monthly submission to JODI, the Joint Organisations Data
            Initiative: demand, refinery output, receipts from gas plants, imports and exports, in kb/d. Stock change and statistical difference is the
            residual: demand − (domestic supply + imports − exports).
          </p>
          <p>
            The big sellers (Qatar, the UAE, Iran, Russia) report nothing to JODI, and Saudi Arabia reports refinery LPG only. So sellers are measured
            &ldquo;mirror&rdquo; style: from the buyers&rsquo; customs records of imports by country of origin (UN Comtrade, HS 271112 propane and 271113
            butanes), converted at 12.4 bbl/t for propane and 10.8 for butanes. Japan and India report monthly; Korea has gaps, so its averages use only the
            months it reported; China&rsquo;s monthly detail is not in the free data.
          </p>
        </Section>

        <Section title="Conversions">
          <p>1 bbl = 42 US gal, so ¢/gal × 0.42 = $/bbl. Propane: 1 metric tonne ≈ {a.conversions.bbl_per_tonne_propane} bbl (the factor used throughout).</p>
          <p>CER export volumes are reported in m³ at 15 °C and converted at 6.2898 bbl/m³.</p>
        </Section>

        <Section title="Assumptions (illustrative, adjust)">
          <ul className="list-disc space-y-1.5 pl-4">
            {Object.entries(a.arb).map(([k, v]) => (
              <li key={k}>
                <span className="text-fg">{v.label}</span>: <span className="num text-fg">{v.value}</span>
                {v.source ? `. Basis: ${v.source}` : ''}
                {v.as_of ? ` (${v.as_of})` : ''}
              </li>
            ))}
            {(['prince_rupert_japan', 'ferndale_japan', 'usgc_japan_panama', 'usgc_japan_cape'] as const).map((k) => (
              <li key={k}>
                <span className="text-fg">Voyage {k.replace(/_/g, ' ').replace('usgc', 'US Gulf')}</span>: <span className="num text-fg">{a.voyage_days[k].value} days</span>.{' '}
                {a.voyage_days[k].source}
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Sources">
          <ul className="space-y-1.5">
            <li>JODI Oil World Database (secondary products, LPG): monthly balances for the US, China, Japan, Korea and India.</li>
            <li>UN Comtrade: monthly LPG imports by origin for Japan, Korea and India (customs records).</li>
            <li>NOAA Climate Prediction Center: daily heating degree days weighted by households heating with bottled/tank LP gas (CONUS).</li>
            <li>Statistics Canada: marketable natural gas production (25-10-0086-01) and propane from gas processing plants (25-10-0036-01).</li>
            <li>Panama Canal costs: GoShips (toll), Panama Canal Authority auction results via Maritime Executive and OPIS.</li>
            <li>U.S. EIA, Weekly Petroleum Status Report: propane/propylene stocks (WPRSTUS1, WPRSTP21, WPRSTP31), production, imports, exports, product supplied. Retrieved {when('propane_weekly.json')}, data to {fmtDate(d.weekly.as_of)}.</li>
            <li>U.S. EIA, spot prices: Mont Belvieu propane (EER_EPLLPA_PF4_Y44MB_DPG). Retrieved {when('propane_prices.json')}, data to {fmtDate(d.prices.as_of)}.</li>
            <li>Canada Energy Regulator, Commodity Statistics: propane export volume by transport mode and by destination. Retrieved {when('canada_exports.json')}, data to {fmtMonth(d.exports.as_of)}.</li>
            <li>Saudi Aramco propane CP: public announcements as reported by Argaam, Argus and others (per month in the Arb tab).</li>
            <li>VLGC freight: OPIS and Baltic assessments as reported by RBN Energy and Alupetra; Clarksons 2025 average via Splash247; Anfil via Riviera.</li>
            <li>Terminal fees: OPIS and RBN Energy reporting. West Coast costs: AltaGas RIPET presentation (GPAC 2019). Conway spread: Hedge Solutions daily spot table.</li>
            <li>Facilities: Port of Prince Rupert, Pembina, AltaGas, Oil &amp; Gas Journal, BIC Magazine, Wikipedia (town coordinates).</li>
          </ul>
        </Section>

        <Section title="Limitations">
          <ul className="list-disc space-y-1.5 pl-4">
            <li>The Asian price is the Saudi CP, a public proxy for the Far East Index (FEI). CP is an FOB contract price; delivered Japan can trade well above it when Middle East supply is disrupted. Use the delivered premium input.</li>
            <li>Freight, terminal fees and rail are assumptions from public reporting, not live assessments. The arb history holds fees and rail at today&rsquo;s values.</li>
            <li>The CP for June and July 2026 is pending: public reports conflict, so those months are left blank rather than guessed.</li>
            <li>CER monthly export data lags about two months. EIA weekly data is preliminary and revised.</li>
            <li>World balance: JODI data lags 2 to 3 months and quality varies by country; customs data lags 2 to 4 months. Russian LPG moving by rail to China and Europe is not captured.</li>
            <li>Map routes are schematic; some facility markers sit at the nearest town.</li>
          </ul>
        </Section>
      </div>
    </div>
  )
}

import { fmtDate, fmtMonth, type NglData } from './data'

/** Sources sheet for the NGL desk: named with as-of dates, not linked (site rule). */
export function NglSourceList({ d }: { d: NglData }) {
  const s = d.meta.sources
  const fresh = (f: string) => (s[f] && !s[f].ok ? ' · last refresh failed, showing last good data' : '')
  const rows = [
    { what: 'US propane stocks and weekly balance', src: 'U.S. EIA Weekly Petroleum Status Report', asOf: `week ending ${fmtDate(d.weekly.as_of)}${fresh('propane_weekly.json')}` },
    { what: 'Mont Belvieu propane spot', src: 'U.S. EIA spot prices', asOf: `${fmtDate(d.prices.as_of)}${fresh('propane_prices.json')}` },
    { what: 'Canadian propane exports by mode and destination', src: 'Canada Energy Regulator, Commodity Statistics', asOf: `${fmtMonth(d.exports.as_of)}${fresh('canada_exports.json')}` },
    { what: 'Saudi Aramco propane CP', src: 'Public announcements (Argaam, Argus and others)', asOf: fmtMonth(d.arb.latest.cp_month) },
    { what: 'VLGC freight', src: 'OPIS and Baltic via RBN Energy and Alupetra; Clarksons via Splash247', asOf: d.content.assumptions.arb.freight_usgc_japan_usd_t.as_of ?? '' },
    { what: 'Terminal fees, rail, Conway spread', src: 'OPIS, RBN Energy, AltaGas (GPAC 2019), Hedge Solutions; illustrative assumptions', asOf: 'see Method' },
    ...(d.global
      ? [
          { what: 'LPG balances: US, China, Japan, Korea, India', src: 'JODI Oil World Database (secondary products)', asOf: fmtMonth(Object.values(d.global.countries).map((c) => c.latest ?? '').sort().at(-1) ?? '') },
          { what: 'LPG imports by origin (Japan, Korea, India)', src: 'UN Comtrade, buyers’ customs records', asOf: fmtMonth(Object.values(d.global.coverage.comtrade_monthly).filter(Boolean).sort().at(-1) ?? '') },
        ]
      : []),
    { what: 'Stock projection and back-test', src: 'Author’s model on EIA data', asOf: fmtDate(d.projection.as_of) },
  ]
  return (
    <div className="space-y-3">
      <ul className="divide-y divide-line">
        {rows.map((r) => (
          <li key={r.what} className="flex items-start justify-between gap-3 py-2.5">
            <div>
              <div className="text-[13px] text-fg">{r.what}</div>
              <div className="text-[12px] text-muted">{r.src}</div>
            </div>
            <span className="shrink-0 pt-1 text-right text-[11px] text-subtle">{r.asOf}</span>
          </li>
        ))}
      </ul>
      <p className="text-[12px] leading-snug text-muted">
        NGL data refreshes weekly after the EIA release (last build {fmtDate(d.meta.built_at)}). Freight, fees and rail are illustrative assumptions you
        can adjust in Inputs.
      </p>
    </div>
  )
}

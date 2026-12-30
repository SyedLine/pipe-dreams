// Word version of the crude one-pager. Run make_brief.py first: it writes assets/brief_content.json
// (the same computed bullets and route table as the PDF) and the map/chart images.
//   node make_brief_docx.mjs [docx-module-dir]
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const require = createRequire(process.argv[2] ? join(process.argv[2], 'x.js') : import.meta.url)
const {
  AlignmentType, BorderStyle, Document, ExternalHyperlink, ImageRun, LevelFormat, Packer, Paragraph, ShadingType, Table,
  TableCell, TableLayoutType, TableRow, TextRun, VerticalAlign, WidthType,
} = require('docx')

const c = JSON.parse(readFileSync(join(HERE, 'assets/brief_content.json'), 'utf8'))
const img = (f) => readFileSync(join(HERE, 'assets', f))
const pngSize = (buf) => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) })

const FONT = 'Arial'
const FG = '111113', MUTED = '5F5F66', SUBTLE = '85858C', LINE = 'E4E4E7', AMBER = 'B86A00', UP = '15803D', DOWN = 'C62828'
const pt = (n) => n * 2 // docx sizes are half-points
const IN = 1440 // DXA per inch
const PAGE_W = 8.5 * IN, MARGIN = 0.75 * IN, CONTENT = PAGE_W - 2 * MARGIN

// "<b>bold</b> plain" -> TextRuns
function runs(html, size = 11, color = FG) {
  return html.split(/(<b>.*?<\/b>)/).filter(Boolean).map((part) => {
    const bold = part.startsWith('<b>')
    // word joiner keeps a minus sign on the same line as its dollar figure
    return new TextRun({ text: part.replace(/<\/?b>/g, '').replace(/−\$/g, '−\u2060$'), bold, size: pt(size), color, font: FONT })
  })
}
const p = (children, opts = {}) => new Paragraph({ children, spacing: { before: 0, after: opts.after ?? 80, line: opts.line }, ...opts.extra })
const t = (text, o = {}) => new TextRun({ text, font: FONT, size: pt(o.size ?? 11), color: o.color ?? FG, bold: o.bold, allCaps: o.caps, characterSpacing: o.spacing })
const NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
const noBorders = { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE }

// Images, scaled to a target width in inches (docx-js takes pixels at 96 dpi)
function image(file, widthIn, alt) {
  const buf = img(file)
  const { w, h } = pngSize(buf)
  const wpx = widthIn * 96
  return new ImageRun({ type: 'png', data: buf, transformation: { width: wpx, height: (wpx * h) / w }, altText: { title: alt, description: alt, name: alt } })
}

// Header: kicker, title, byline + QR code on the right
const QR_IN = 0.85
const head = new Table({
  width: { size: CONTENT, type: WidthType.DXA },
  columnWidths: [CONTENT - QR_IN * IN - 120, QR_IN * IN + 120],
  layout: TableLayoutType.FIXED,
  borders: noBorders,
  rows: [
    new TableRow({
      children: [
        new TableCell({
          width: { size: CONTENT - QR_IN * IN - 120, type: WidthType.DXA },
          borders: noBorders,
          margins: { left: 0, right: 0, top: 0, bottom: 0 },
          children: [
            p([t('Portfolio project  ·  crude egress and routing', { size: 8.5, bold: true, color: AMBER, caps: true, spacing: 10 })], { after: 40 }),
            p([t('Pipe Dreams: where should a Hardisty heavy barrel go this month?', { size: 17, bold: true })], { after: 60 }),
            p([
              t('Syed Ifraz Ahsan', { size: 9.5, bold: true, color: MUTED }),
              t(' · designed and built end to end · live: ', { size: 9.5, color: MUTED }),
              new ExternalHyperlink({ link: c.url, children: [new TextRun({ text: c.link, style: 'Hyperlink', font: FONT, size: pt(9.5), color: AMBER, underline: {} })] }),
            ], { after: 0 }),
          ],
        }),
        new TableCell({
          width: { size: QR_IN * IN + 120, type: WidthType.DXA },
          borders: noBorders,
          verticalAlign: VerticalAlign.TOP,
          margins: { left: 0, right: 0, top: 0, bottom: 0 },
          children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [image('qr.png', QR_IN, 'QR code to the live Pipe Dreams site')] })],
        }),
      ],
    }),
  ],
})

const intro = p(
  runs(
    'Seven routes out of Hardisty, each priced back to Hardisty on filed tolls, destination discounts and freight, then checked against how full the pipes are. ' +
      'It is the question a crude scheduler answers every nomination cycle: <b>which line, how much space, and what changes when one goes down.</b>',
    10.5,
  ),
  { after: 100, extra: { border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: LINE, space: 6 } } } },
)

const bullets = c.bullets.map(
  (b) => new Paragraph({ numbering: { reference: 'dots', level: 0 }, spacing: { before: 0, after: 60 }, children: runs(b, 10) }),
)

// Route table (right column)
const RIGHT = 3.5 * IN
const colW = [0.46, 0.16, 0.18, 0.2].map((f) => Math.round(f * RIGHT))
colW[3] = RIGHT - colW[0] - colW[1] - colW[2]
const cellBorder = { top: NONE, left: NONE, right: NONE, bottom: { style: BorderStyle.SINGLE, size: 4, color: LINE } }
const routeTable = new Table({
  width: { size: RIGHT, type: WidthType.DXA },
  borders: noBorders,
  columnWidths: colW,
  layout: TableLayoutType.FIXED,
  rows: c.rows.map(
    (r, i) =>
      new TableRow({
        tableHeader: i === 0,
        children: r.map(
          (v, j) =>
            new TableCell({
              width: { size: colW[j], type: WidthType.DXA },
              borders: cellBorder,
              shading: i === 1 ? { type: ShadingType.CLEAR, fill: 'FDF3E3', color: 'auto' } : undefined,
              margins: { top: 30, bottom: 30, left: 50, right: 50 },
              children: [
                new Paragraph({
                  alignment: j ? AlignmentType.RIGHT : AlignmentType.LEFT,
                  children: [
                    t(String(v), {
                      size: i === 0 ? 7.5 : 8.5,
                      bold: i === 0,
                      color: i === 0 ? MUTED : j === 3 ? (String(v).startsWith('−') ? DOWN : UP) : FG,
                    }),
                  ],
                }),
              ],
            }),
        ),
      }),
  ),
})

const LEFT = CONTENT - RIGHT - 0.2 * IN
const small = (text, after = 60) => p([t(text, { size: 7.5, color: SUBTLE })], { after })
const h2 = (text) => p([t(text, { size: 10.5, bold: true })], { after: 30 })
const body = new Table({
  width: { size: CONTENT, type: WidthType.DXA },
  columnWidths: [LEFT, CONTENT - LEFT],
  layout: TableLayoutType.FIXED,
  borders: noBorders,
  rows: [
    new TableRow({
      children: [
        new TableCell({
          width: { size: LEFT, type: WidthType.DXA },
          borders: noBorders,
          margins: { left: 0, right: 160, top: 0, bottom: 0 },
          children: [
            h2('The routes, and the heavy-crude refineries at the end of them'),
            small('Largest coking refineries per PADD, sized by crude capacity (kb/d), with operator', 40),
            p([image('crude_map_crop.png', LEFT / IN - 0.12, 'Map of the seven crude routes out of Hardisty with the largest coking refineries')], { after: 40 }),
            small(
              'Solid: pipeline; dotted: tanker; ticked: rail. Refineries from the EIA Refinery Capacity Report 2026; amber ring = coker; locations approximate. ' +
                'Basemap © OpenStreetMap contributors © CARTO.',
            ),
          ],
        }),
        new TableCell({
          width: { size: CONTENT - LEFT, type: WidthType.DXA },
          borders: noBorders,
          margins: { left: 0, right: 0, top: 0, bottom: 0 },
          children: [
            h2('What each route costs, and nets'),
            small(`US$/bbl, heavy crude · ${c.prices_month} prices`, 40),
            routeTable,
            small(
              `Toll = filed pipeline toll (TMX: Edmonton to Westridge at C$${c.fx.toFixed(4)}/US$ plus a Hardisty transfer, before tanker freight); ` +
                `rail = all-in unit train (PFL, ${c.rail_asof}). Mainline to USGC via Flanagan South. *Mostly contracted. †Express term rate. ` +
                'Netback = benchmark + heavy-sour discount − toll − freight.',
              100,
            ),
            h2('How close are the pipes to full?'),
            small(`Throughput vs available capacity, Mb/d · to ${c.throughput_month} · CER open data`, 30),
            p([image('egress.png', RIGHT / IN, 'Mainline and Trans Mountain throughput against available capacity, last 24 months')], { after: 0 }),
          ],
        }),
      ],
    }),
  ],
})

const mpc = c.marathon.length > 1 ? `${c.marathon.slice(0, -1).join(', ')} and ${c.marathon.at(-1)}` : c.marathon[0]
const job = [
  ['Capacity and space. ', `Throughput vs capacity for the Mainline and TMX each month; scenarios replay 2023's full pipes and a TMX outage, and the routes re-rank live.`],
  ['Cost of each route. ', 'Every toll, freight rate and destination discount is an adjustable input with its source and date, so a route change is priced in seconds.'],
  ['Where the barrel lands. ', `Refining and coking capacity by PADD, the largest coking refineries (including Marathon's ${mpc}) and each PADD's Canadian import share.`],
].map(([lead, text]) => new Paragraph({ numbering: { reference: 'dots', level: 0 }, spacing: { before: 0, after: 50 }, children: [t(lead, { size: 10, bold: true }), t(text, { size: 10, color: MUTED })] }))

const doc = new Document({
  creator: 'Syed Ifraz Ahsan',
  title: 'Pipe Dreams: crude egress and routing brief',
  styles: { default: { document: { run: { font: FONT, size: pt(10.5) } } } },
  numbering: {
    config: [{ reference: 'dots', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 260, hanging: 200 } } } }] }],
  },
  sections: [
    {
      properties: { page: { size: { width: PAGE_W, height: 11 * IN }, margin: { top: 0.6 * IN, bottom: 0.6 * IN, left: MARGIN, right: MARGIN } } },
      children: [
        head,
        p([], { after: 60 }),
        intro,
        ...bullets,
        p([], { after: 60 }),
        body,
        p([], { after: 60, extra: { border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: FG, space: 4 } } } }),
        p([t('Built for the scheduling job', { size: 10.5, bold: true })], { after: 40 }),
        ...job,
        p(
          [
            t('How it is built: ', { size: 8, bold: true, color: MUTED }),
            t(
              'React, TypeScript and MapLibre on GitHub Pages; automated refresh of EIA, CER, Bank of Canada and CrudeMonitor data every 3 days; failed sources keep their last good value and are flagged stale. ' +
                'Public data only. Not investment advice.',
              { size: 8, color: MUTED },
            ),
          ],
          { after: 0, extra: { spacing: { before: 60 } } },
        ),
      ],
    },
  ],
})

const out = join(HERE, 'Syed_Ahsan_Pipe_Dreams_Crude_Brief.docx')
writeFileSync(out, await Packer.toBuffer(doc))
console.log('wrote', out)

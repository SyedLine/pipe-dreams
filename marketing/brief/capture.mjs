// Capture the crude map (light theme) and scrape the live numbers the one-pager quotes.
// Usage: node capture.mjs [site-url]   (needs Playwright; run `npm run build && npx vite preview` first)
import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'

const base = process.argv[2] ?? 'http://localhost:4173/pipe-dreams/'
const out = process.argv[3] ?? 'assets'
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1200, height: 700 }, deviceScaleFactor: 2.5, colorScheme: 'light' })
await ctx.addInitScript(() => {
  localStorage.setItem('pd-theme', 'light')
  // Refineries layer on: top coking refineries by PADD, sized by crude capacity, with operator logos
  localStorage.setItem('pd-map-layers', JSON.stringify({ proposed: false, padds: false, refineries: true }))
})
const page = await ctx.newPage()
await page.goto(base, { waitUntil: 'networkidle' })
await page.waitForTimeout(5000)
// Hide map zoom controls and the layer legend strip (the lane board stays)
await page.addStyleTag({ content: '.maplibregl-ctrl-bottom-right, .maplibregl-ctrl-bottom-left { display: none !important; }' })
const mapText = await page.locator('main').innerText() // lane board, read before it is hidden
// Hide the floating panels over the map: lane board (repeats the brief's table), line legend and the
// coking-refinery key (the brief's caption explains them)
await page.evaluate(() => {
  for (const el of document.querySelectorAll('main [class*="backdrop-blur"]')) el.style.display = 'none'
  const marks = ['vs hardisty', 'coking refineries only', 'proposed']
  const leaves = [...document.querySelectorAll('main *')].filter((el) => el.children.length === 0 && marks.some((m) => (el.textContent ?? '').toLowerCase().includes(m)))
  for (let el of leaves) {
    while (el && el.tagName !== 'MAIN') {
      const pos = getComputedStyle(el).position
      if (pos === 'absolute' || pos === 'fixed') { el.style.display = 'none'; break }
      el = el.parentElement
    }
  }
})
await page.waitForTimeout(300)
await page.locator('main').screenshot({ path: out + '/crude_map.png' })
const best = await page.locator('header, body').first().innerText()
await page.goto(base + 'egress', { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
const egress = await page.locator('main').innerText()
await page.goto(base + 'rankings', { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
const rankings = await page.locator('main').innerText()
writeFileSync(out + '/scrape.json', JSON.stringify({ mapText, best: best.slice(0, 600), egress, rankings }, null, 1))
await browser.close()
console.log('ok')

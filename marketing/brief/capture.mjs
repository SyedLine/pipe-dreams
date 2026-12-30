// Capture the crude map (light theme) and scrape the live numbers the one-pager quotes.
// Usage: node capture.mjs [site-url]   (needs Playwright; run `npm run build && npx vite preview` first)
import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'

const base = process.argv[2] ?? 'http://localhost:4173/pipe-dreams/'
const out = process.argv[3] ?? 'assets'
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1320, height: 700 }, deviceScaleFactor: 2.5, colorScheme: 'light' })
await ctx.addInitScript(() => localStorage.setItem('pd-theme', 'light'))
const page = await ctx.newPage()
await page.goto(base, { waitUntil: 'networkidle' })
await page.waitForTimeout(3500)
// Hide map zoom controls and the layer legend strip (the lane board stays)
await page.addStyleTag({ content: '.maplibregl-ctrl-bottom-right, .maplibregl-ctrl-bottom-left { display: none !important; }' })
await page.waitForTimeout(300)
await page.locator('main').screenshot({ path: out + '/crude_map.png' })
const mapText = await page.locator('main').innerText()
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

// Capture the NGL flow map (light theme, overlays hidden) as a static image for the brief.
// Usage: node capture_map.mjs <site-url> <out.png>   (needs Playwright; see ngl/README.md)
import { chromium } from 'playwright'

const [url = 'http://localhost:4173/pipe-dreams/ngl', out = 'assets/map.png'] = process.argv.slice(2)
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 860, height: 470 }, deviceScaleFactor: 3, colorScheme: 'light' })
await ctx.addInitScript(() => localStorage.setItem('pd-theme', 'light'))
const page = await ctx.newPage()
await page.goto(url, { waitUntil: 'networkidle' })
await page.waitForTimeout(3500)
// Hide floating cards and map controls so only routes, nodes and labels remain
await page.addStyleTag({ content: '.backdrop-blur-xl, .maplibregl-ctrl-bottom-right { display: none !important; }' })
await page.waitForTimeout(300)
await page.locator('main').screenshot({ path: out })
await browser.close()
console.log('map ->', out)

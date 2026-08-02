import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3000'
const output = fileURLToPath(
  new URL('../../docs/screenshots/storefront.png', import.meta.url),
)

const browser = await chromium.launch()
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
  })
  await page.goto(baseURL, { waitUntil: 'networkidle' })
  await page.screenshot({ path: output, fullPage: true })
  console.log(`Saved storefront screenshot to ${output}`)
} finally {
  await browser.close()
}

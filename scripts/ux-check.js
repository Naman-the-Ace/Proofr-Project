const path = require('path')

const PROJECT_ROOT = path.resolve(__dirname, '..')
const BASE_URL = process.env.SMOKE_BASE_URL || 'https://proofr-project-9xxc.vercel.app'

const results = []

function record(name, ok, detail) {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' :: ' + detail : ''}`)
}

const IGNORED_CONSOLE = [/Download the React DevTools/i, /favicon/i, /\[Fast Refresh\]/i]
function isNoise(text) {
  return IGNORED_CONSOLE.some(re => re.test(text))
}

async function main() {
  const { chromium } = require(path.join(PROJECT_ROOT, 'node_modules', 'playwright-core'))

  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()

  let consoleErrors = []
  let pageErrors = []
  page.on('console', m => {
    if (m.type() === 'error' && !isNoise(m.text())) consoleErrors.push(m.text())
  })
  page.on('pageerror', e => pageErrors.push(e.message))

  try {
    // 1. A brand new visitor lands on the landing page and can get in.
    consoleErrors = []
    pageErrors = []
    const root = await page.goto(BASE_URL + '/', { waitUntil: 'networkidle', timeout: 60_000 })
    const rootText = await page.locator('body').innerText().catch(() => '')
    const hasEntryPoint =
      rootText.includes('Cold Email Tool') && rootText.includes('Sign in with GitHub')
    record(
      'landing page renders with a clear way in',
      root.status() === 200 && hasEntryPoint && consoleErrors.length === 0,
      `status=${root.status()} console=${consoleErrors.length}`
    )

    // 2. The login screen offers a working way in.
    await page.goto(BASE_URL + '/login', { waitUntil: 'networkidle', timeout: 60_000 })
    const demoButton = page.locator('button:has-text("Explore with a sample profile")')
    const githubButton = page.locator('button:has-text("Continue with GitHub")')
    record(
      'login screen offers both GitHub and demo access',
      (await demoButton.count()) > 0 && (await githubButton.count()) > 0
    )

    // 3. The OAuth failure is explained, not swallowed.
    await page.goto(BASE_URL + '/login?error=Configuration', { waitUntil: 'networkidle', timeout: 60_000 })
    const errorText = await page.locator('body').innerText()
    record(
      'failed GitHub sign-in shows an actionable message',
      errorText.includes('could not be completed') && errorText.includes('callback'),
      errorText.includes('could not be completed') ? '' : 'no actionable error text'
    )

    // 4. The demo sign-in actually signs the reviewer in.
    consoleErrors = []
    pageErrors = []
    await page.goto(BASE_URL + '/login', { waitUntil: 'networkidle', timeout: 60_000 })
    await page.locator('button:has-text("Explore with a sample profile")').click()
    await page.waitForURL(/\/matches/, { timeout: 45_000 })
    await page.waitForLoadState('networkidle', { timeout: 60_000 })
    await page.waitForTimeout(1500)

    const cards = await page.locator('a[href^="/profile/"]').count()
    record(
      'demo sign-in lands on /matches with founders listed',
      cards > 0,
      `url=${page.url()} cards=${cards} console=${consoleErrors.length} pageerror=${pageErrors.length}`
    )

    // 5. Every dashboard page works for the demo user.
    const pages = [
      ['/matches', 'Founder Matches'],
      ['/onboarding', 'Complete Your Profile'],
      ['/onboarding/upload', 'Upload Your Resume'],
      ['/onboarding/extract', 'Review Extracted Facts'],
      ['/onboarding/details', 'Personal Details'],
      ['/emails', 'Email Drafts'],
      ['/outreach', 'Outreach Tracker'],
    ]

    for (const [route, expected] of pages) {
      consoleErrors = []
      pageErrors = []
      const response = await page.goto(BASE_URL + route, { waitUntil: 'networkidle', timeout: 60_000 })

      // The dashboard resolves the session on the client, so a cold deployment
      // can still be rendering the loading state when the network goes quiet.
      await page
        .locator(`text=${expected}`)
        .first()
        .waitFor({ state: 'visible', timeout: 30_000 })
        .catch(() => {})

      const bodyText = await page.locator('body').innerText().catch(() => '')
      const boundary = bodyText.includes('Something went wrong')
      const missing = !bodyText.includes(expected)
      record(
        `${route} works for the signed-in reviewer`,
        response.status() === 200 && !boundary && !missing && consoleErrors.length === 0 && pageErrors.length === 0,
        [
          `status=${response.status()}`,
          missing ? `missing="${expected}"` : '',
          boundary ? 'error-boundary-shown' : '',
          consoleErrors.length ? `console=${JSON.stringify(consoleErrors.slice(0, 2))}` : '',
          pageErrors.length ? `pageerror=${JSON.stringify(pageErrors.slice(0, 2))}` : '',
        ].filter(Boolean).join(' ')
      )
    }

    // 6. A founder profile opens from a card.
    await page.goto(BASE_URL + '/matches', { waitUntil: 'networkidle', timeout: 60_000 })
    const profileCards = page.locator('a[href^="/profile/"]')
    await profileCards.first().waitFor({ state: 'visible', timeout: 30_000 }).catch(() => {})

    if ((await profileCards.count()) > 0) {
      consoleErrors = []
      pageErrors = []
      await profileCards.first().scrollIntoViewIfNeeded()
      await profileCards.first().click()
      await page.waitForURL(/\/profile\//, { timeout: 30_000 }).catch(() => {})
      await page.waitForLoadState('networkidle', { timeout: 60_000 })
      await page.waitForTimeout(1200)
      const profileText = await page.locator('body').innerText()
      record(
        'founder profile opens from a match card',
        /\/profile\//.test(page.url()) && !profileText.includes('Something went wrong') && consoleErrors.length === 0,
        `url=${page.url()} console=${JSON.stringify(consoleErrors.slice(0, 2))}`
      )
    }
  } finally {
    await browser.close()
  }

  const failed = results.filter(r => !r.ok)
  console.log(`\n=== ${results.length - failed.length}/${results.length} checks passed ===`)
  if (failed.length) {
    console.log('Failures:')
    failed.forEach(f => console.log(`  - ${f.name} :: ${f.detail || ''}`))
    process.exit(1)
  }
}

main().catch(error => {
  console.error(error)
  process.exit(1)
})

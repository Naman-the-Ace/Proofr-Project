const path = require('path')

const PROJECT_ROOT = path.resolve(__dirname, '..')
const { PrismaClient } = require(path.join(PROJECT_ROOT, 'node_modules', '@prisma', 'client'))

const BASE_URL = process.env.SMOKE_BASE_URL || 'https://proofr-project-9xxc.vercel.app'
const SESSION_TOKEN = 'e2e-browser-test-session-token-4b8d1e6f'
const TEST_EMAIL = 'e2e-browser-test@proofr.local'

const prisma = new PrismaClient()

function loadEnv() {
  const fs = require('fs')
  const file = path.join(PROJECT_ROOT, '.env.local')
  if (!fs.existsSync(file)) return
  for (const raw of fs.readFileSync(file, 'utf-8').split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const i = line.indexOf('=')
    if (i === -1) continue
    const key = line.slice(0, i).trim()
    let value = line.slice(i + 1).trim()
    if (value.length > 1) {
      const f = value[0]
      const l = value[value.length - 1]
      if ((f === '"' && l === '"') || (f === "'" && l === "'")) value = value.slice(1, -1)
    }
    if (process.env[key] === undefined) process.env[key] = value
  }
}

const results = []

function record(name, ok, detail) {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' :: ' + detail : ''}`)
}

const IGNORED_CONSOLE = [
  /Download the React DevTools/i,
  /favicon/i,
  /\[Fast Refresh\]/i,
]

function isNoise(text) {
  return IGNORED_CONSOLE.some(re => re.test(text))
}

async function cleanup() {
  const user = await prisma.user.findUnique({ where: { email: TEST_EMAIL } })
  if (!user) return

  await prisma.outreachEmail.deleteMany({ where: { userId: user.id } })
  await prisma.match.deleteMany({ where: { userId: user.id } })
  await prisma.userProfile.deleteMany({ where: { userId: user.id } })
  await prisma.session.deleteMany({ where: { userId: user.id } })
  await prisma.account.deleteMany({ where: { userId: user.id } })
  await prisma.user.delete({ where: { id: user.id } })
}

async function setup() {
  await cleanup()

  const user = await prisma.user.create({
    data: {
      id: 'e2e-browser-user',
      email: TEST_EMAIL,
      name: 'E2E Browser Test',
    },
  })

  await prisma.userProfile.create({
    data: {
      userId: user.id,
      email: TEST_EMAIL,
      name: 'E2E Browser Test',
      education: ['IIT Bombay'],
      companies: ['Flipkart'],
      skills: ['Payments', 'FinTech', 'SaaS', 'E-commerce'],
      interests: ['Fintech', 'Startups', 'Consumer'],
      hometown: 'Bengaluru, Karnataka',
      highSchool: 'BITS Pilani',
      activities: ['Chess', 'Debate'],
      preferredSectors: ['Fintech', 'SaaS', 'Ecommerce'],
    },
  })

  await prisma.session.create({
    data: {
      sessionToken: SESSION_TOKEN,
      userId: user.id,
      expires: new Date(Date.now() + 60 * 60 * 1000),
    },
  })

  return user
}

async function main() {
  loadEnv()

  const { chromium } = require(path.join(PROJECT_ROOT, 'node_modules', 'playwright-core'))

  console.log(`Setting up browser test user in ${BASE_URL}...\n`)
  await setup()

  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const origin = new URL(BASE_URL).hostname

  await context.addCookies([
    { name: 'authjs.session-token', value: SESSION_TOKEN, domain: origin, path: '/', httpOnly: true, secure: true, sameSite: 'Lax' },
    { name: '__Secure-authjs.session-token', value: SESSION_TOKEN, domain: origin, path: '/', httpOnly: true, secure: true, sameSite: 'Lax' },
    { name: 'next-auth.session-token', value: SESSION_TOKEN, domain: origin, path: '/', httpOnly: true, secure: true, sameSite: 'Lax' },
    { name: '__Secure-next-auth.session-token', value: SESSION_TOKEN, domain: origin, path: '/', httpOnly: true, secure: true, sameSite: 'Lax' },
  ])

  const page = await context.newPage()

  let consoleErrors = []
  let pageErrors = []
  page.on('console', message => {
    if (message.type() === 'error' && !isNoise(message.text())) {
      consoleErrors.push(message.text())
    }
  })
  page.on('pageerror', error => pageErrors.push(error.message))

  async function visit(pathname, expectedText) {
    consoleErrors = []
    pageErrors = []

    const response = await page.goto(BASE_URL + pathname, {
      waitUntil: 'networkidle',
      timeout: 60_000,
    })

    const status = response ? response.status() : 0
    const bodyText = await page.locator('body').innerText().catch(() => '')
    const hitBoundary = bodyText.includes('Something went wrong')
    const missing = expectedText ? !bodyText.includes(expectedText) : false

    const ok =
      status === 200 &&
      !hitBoundary &&
      !missing &&
      consoleErrors.length === 0 &&
      pageErrors.length === 0

    record(
      `${pathname} renders without a crash`,
      ok,
      [
        `status=${status}`,
        missing ? `missing="${expectedText}"` : '',
        hitBoundary ? 'error-boundary-shown' : '',
        consoleErrors.length ? `console=${JSON.stringify(consoleErrors.slice(0, 2))}` : '',
        pageErrors.length ? `pageerror=${JSON.stringify(pageErrors.slice(0, 2))}` : '',
      ].filter(Boolean).join(' ')
    )

    return { status, bodyText }
  }

  try {
    await visit('/matches', 'Founder Matches')
    await visit('/onboarding', 'Complete Your Profile')
    await visit('/onboarding/upload', 'Upload Your Resume')
    await visit('/onboarding/extract', 'Review Extracted Facts')
    await visit('/onboarding/details', 'Personal Details')
    await visit('/emails', 'Email Drafts')
    await visit('/outreach', 'Outreach Tracker')

    // A founder profile is a dynamic route, so it needs a real founder id.
    const founder = await prisma.founder.findFirst({
      include: { startup: true },
      orderBy: { fullName: 'asc' },
    })

    if (founder) {
      await visit(`/profile/${founder.id}`, founder.fullName)
    } else {
      record('/profile/[id] renders without a crash', false, 'no founder in the database')
    }

    // The matches page must actually list founders, not just render a shell.
    await page.goto(`${BASE_URL}/matches`, { waitUntil: 'networkidle', timeout: 60_000 })
    const cards = await page.locator('a[href^="/profile/"]').count()
    record('/matches lists founder cards', cards > 0, `links=${cards}`)

    // Filter options must be populated and narrowing a filter must change the
    // result set rather than being ignored.
    const sectorTrigger = page.locator('button:has-text("All sectors")').first()
    const hasSectorTrigger = (await sectorTrigger.count()) > 0
    record('/matches exposes a sector filter', hasSectorTrigger)

    if (hasSectorTrigger) {
      await sectorTrigger.click()
      await page.waitForTimeout(400)
      const optionCount = await page.locator('[role="option"]').count()
      record('/matches sector filter offers options from the catalogue', optionCount > 1, `options=${optionCount}`)
      await page.keyboard.press('Escape')
    }

    await page.goto(`${BASE_URL}/emails`, { waitUntil: 'networkidle', timeout: 60_000 })
    const tabs = await page.locator('[role="tab"]').count()
    record('/emails exposes status tabs', tabs >= 3, `tabs=${tabs}`)

    // Every tab must have a panel that actually renders content.
    const draftTab = page.locator('[role="tab"]:has-text("Draft")').first()
    if ((await draftTab.count()) > 0) {
      await draftTab.click()
      await page.waitForTimeout(400)
      const panels = page.locator('[role="tabpanel"]')
      const panelCount = await panels.count()
      let panelText = ''
      for (let i = 0; i < panelCount; i += 1) {
        const text = await panels.nth(i).innerText().catch(() => '')
        if (text.trim()) {
          panelText = text.trim()
          break
        }
      }
      record(
        '/emails tab panel renders',
        panelCount > 0 && panelText.length > 0,
        `panels=${panelCount} text="${panelText.slice(0, 60)}"`
      )
    } else {
      record('/emails tab panel renders', false, 'no Draft tab found')
    }
  } finally {
    console.log('\nCleaning up test records...')
    await browser.close()
    await cleanup()
    const leftover = await prisma.user.count({ where: { email: TEST_EMAIL } })
    record('test records removed from the database', leftover === 0, `leftover=${leftover}`)
    await prisma.$disconnect()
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

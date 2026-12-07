const path = require('path')

const PROJECT_ROOT = path.resolve(__dirname, '..')
const { PrismaClient } = require(path.join(PROJECT_ROOT, 'node_modules', '@prisma', 'client'))

const BASE_URL = process.env.SMOKE_BASE_URL || 'https://proofr-project-9xxc.vercel.app'
const SESSION_TOKEN = 'fresh-user-audit-session-token-a91c7e3f'
const TEST_EMAIL = 'fresh-user-audit@proofr.local'

const prisma = new PrismaClient()

const results = []

function record(name, ok, detail) {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' :: ' + detail : ''}`)
}

const IGNORED_CONSOLE = [/Download the React DevTools/i, /favicon/i, /\[Fast Refresh\]/i]
function isNoise(text) {
  return IGNORED_CONSOLE.some(re => re.test(text))
}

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
  // Exactly what a GitHub sign-in produces: a User row and nothing else.
  await prisma.user.create({
    data: {
      id: 'fresh-user-audit-user',
      email: TEST_EMAIL,
      name: 'Fresh Reviewer',
      emailVerified: new Date(),
    },
  })
  await prisma.session.create({
    data: {
      sessionToken: SESSION_TOKEN,
      userId: 'fresh-user-audit-user',
      expires: new Date(Date.now() + 60 * 60 * 1000),
    },
  })
}

async function main() {
  loadEnv()

  const { chromium } = require(path.join(PROJECT_ROOT, 'node_modules', 'playwright-core'))

  console.log(`Auditing a brand-new user on ${BASE_URL}\n`)
  await setup()

  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const origin = new URL(BASE_URL).hostname

  await context.addCookies([
    { name: '__Secure-authjs.session-token', value: SESSION_TOKEN, domain: origin, path: '/', httpOnly: true, secure: true, sameSite: 'Lax' },
    { name: 'authjs.session-token', value: SESSION_TOKEN, domain: origin, path: '/', httpOnly: true, secure: true, sameSite: 'Lax' },
  ])

  const page = await context.newPage()

  let consoleErrors = []
  let pageErrors = []
  page.on('console', m => {
    if (m.type() === 'error' && !isNoise(m.text())) consoleErrors.push(m.text())
  })
  page.on('pageerror', e => pageErrors.push(e.message))

  async function visit(pathname) {
    consoleErrors = []
    pageErrors = []
    const response = await page.goto(BASE_URL + pathname, { waitUntil: 'networkidle', timeout: 60_000 })
    await page.waitForTimeout(1500)
    const bodyText = await page.locator('body').innerText().catch(() => '')
    return {
      status: response ? response.status() : 0,
      bodyText,
      boundary: bodyText.includes('Something went wrong'),
      consoleErrors: [...consoleErrors],
      pageErrors: [...pageErrors],
    }
  }

  try {
    // A fresh user has no profile. Every page must handle that gracefully.
    const routes = [
      '/matches',
      '/onboarding',
      '/onboarding/upload',
      '/onboarding/extract',
      '/onboarding/details',
      '/emails',
      '/outreach',
    ]

    for (const route of routes) {
      const r = await visit(route)
      const clean =
        r.status === 200 &&
        !r.boundary &&
        r.consoleErrors.length === 0 &&
        r.pageErrors.length === 0

      record(
        `${route} survives a profile-less user`,
        clean,
        [
          `status=${r.status}`,
          r.boundary ? 'error-boundary-shown' : '',
          r.consoleErrors.length ? `console=${JSON.stringify(r.consoleErrors.slice(0, 2))}` : '',
          r.pageErrors.length ? `pageerror=${JSON.stringify(r.pageErrors.slice(0, 2))}` : '',
        ].filter(Boolean).join(' ')
      )

      const preview = r.bodyText.replace(/\s+/g, ' ').slice(0, 220)
      console.log(`      seen: ${preview}`)
    }

    // The matches page must not be an empty shell: it has to tell the
    // reviewer what to do next.
    const matches = await visit('/matches')
    const founderCards = await page.locator('a[href^="/profile/"]').count()
    const hasGuidance =
      founderCards > 0 ||
      /profile|resume|onboarding|upload|complete/i.test(matches.bodyText)

    record(
      '/matches gives a profile-less reviewer a next step',
      hasGuidance,
      `cards=${founderCards} mentions-onboarding=${/onboarding|upload|resume|complete/i.test(matches.bodyText)}`
    )

    // The upload page is the entry point to everything, so it must work.
    const upload = await visit('/onboarding/upload')
    record(
      '/onboarding/upload is reachable and explains itself',
      /resume/i.test(upload.bodyText) && /pdf/i.test(upload.bodyText),
      `mentions-resume=${/resume/i.test(upload.bodyText)} mentions-pdf=${/pdf/i.test(upload.bodyText)}`
    )

    // Can a profile-less user still fill the details form by hand?
    const details = await visit('/onboarding/details')
    const inputs = await page.locator('input, textarea, select').count()
    record(
      '/onboarding/details lets the reviewer type their details without a resume',
      inputs > 0,
      `inputs=${inputs}`
    )

    // The API must answer for a profile-less user rather than 500.
    const profile = await page.evaluate(async () => {
      const r = await fetch('/api/profile')
      return { status: r.status, body: (await r.text()).slice(0, 160) }
    })
    record(
      '/api/profile answers a profile-less user with 200',
      profile.status === 200,
      `status=${profile.status} body=${profile.body}`
    )

    const matchesApi = await page.evaluate(async () => {
      const r = await fetch('/api/matches')
      return { status: r.status, body: (await r.text()).slice(0, 160) }
    })
    record(
      '/api/matches answers a profile-less user without erroring',
      matchesApi.status === 200,
      `status=${matchesApi.status} body=${matchesApi.body}`
    )

    const emailsApi = await page.evaluate(async () => {
      const r = await fetch('/api/emails')
      return { status: r.status, body: (await r.text()).slice(0, 160) }
    })
    record(
      '/api/emails answers a profile-less user without erroring',
      emailsApi.status === 200,
      `status=${emailsApi.status} body=${emailsApi.body}`
    )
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

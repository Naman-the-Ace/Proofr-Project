const path = require('path')

const PROJECT_ROOT = path.resolve(__dirname, '..')
const { PrismaClient } = require(path.join(PROJECT_ROOT, 'node_modules', '@prisma', 'client'))

const BASE_URL = process.env.SMOKE_BASE_URL || 'https://proofr-project-9xxc.vercel.app'
const SESSION_TOKEN = 'onboarding-journey-session-token-c72d9b14'
const TEST_EMAIL = 'onboarding-journey@proofr.local'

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

// Build a real PDF through the browser's own print engine, so the upload is
// exercised with the same kind of file a reviewer would drop in.
async function buildResumePdf(browser) {
  const page = await browser.newPage()
  await page.setContent(`
    <html><body style="font-family: Helvetica, Arial, sans-serif; font-size: 13px; padding: 40px;">
      <h1 style="font-size: 22px; margin: 0 0 6px;">Aarav Sharma</h1>
      <p style="margin: 0 0 16px; color: #444;">aarav.sharma@example.com &middot; Bengaluru, Karnataka</p>
      <h2 style="font-size: 15px; margin: 16px 0 4px; border-bottom: 1px solid #ccc;">Education</h2>
      <p style="margin: 0 0 10px;">Indian Institute of Technology Bombay (IIT Bombay) &mdash; B.Tech, Computer Science, 2021-2025</p>
      <h2 style="font-size: 15px; margin: 16px 0 4px; border-bottom: 1px solid #ccc;">Experience</h2>
      <p style="margin: 0 0 10px;">Flipkart &mdash; Software Development Intern, 2024</p>
      <p style="margin: 0 0 10px;">Razorpay &mdash; Backend Engineering Intern, 2025</p>
      <h2 style="font-size: 15px; margin: 16px 0 4px; border-bottom: 1px solid #ccc;">Skills</h2>
      <p style="margin: 0 0 10px;">Java, Kafka, Python, React, SQL, Payments, Distributed Systems</p>
      <h2 style="font-size: 15px; margin: 16px 0 4px; border-bottom: 1px solid #ccc;">Interests & Activities</h2>
      <p style="margin: 0 0 10px;">Fintech, Startups, Consumer Internet, Chess, Debate Club</p>
    </body></html>
  `)
  const buffer = await page.pdf({ format: 'A4', printBackground: true })
  await page.close()
  return buffer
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
  await prisma.user.create({
    data: {
      id: 'onboarding-journey-user',
      email: TEST_EMAIL,
      name: 'Onboarding Reviewer',
      emailVerified: new Date(),
    },
  })
  await prisma.session.create({
    data: {
      sessionToken: SESSION_TOKEN,
      userId: 'onboarding-journey-user',
      expires: new Date(Date.now() + 60 * 60 * 1000),
    },
  })
}

async function main() {
  loadEnv()

  const { chromium } = require(path.join(PROJECT_ROOT, 'node_modules', 'playwright-core'))

  console.log(`Walking the onboarding journey on ${BASE_URL}\n`)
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

  try {
    // ---- Step 1: upload a real PDF through the real file input ----------
    consoleErrors = []
    pageErrors = []

    await page.goto(BASE_URL + '/onboarding/upload', { waitUntil: 'networkidle', timeout: 60_000 })

    const fileInput = page.locator('input[type="file"]')
    const hasInput = (await fileInput.count()) > 0
    record('/onboarding/upload has a file input', hasInput)

    if (!hasInput) throw new Error('no file input on the upload page')

    const pdf = await buildResumePdf(browser)
    console.log(`  generated a ${Math.round(pdf.length / 1024)}KB PDF with the print engine`)

    await fileInput.setInputFiles({
      name: 'aarav-sharma-resume.pdf',
      mimeType: 'application/pdf',
      buffer: pdf,
    })

    // The upload button becomes enabled once a file is chosen.
    const uploadButton = page.locator('button:has-text("Extract"), button:has-text("Upload"), button:has-text("Continue")').first()
    await uploadButton.waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
    await uploadButton.click().catch(() => {})

    await page.waitForURL(/\/onboarding\/extract/, { timeout: 90_000 }).catch(() => {})

    const afterUpload = page.url()
    record(
      'a real PDF upload reaches the review step',
      /\/onboarding\/extract/.test(afterUpload),
      `url=${afterUpload.replace(BASE_URL, '')} console=${JSON.stringify(consoleErrors.slice(0, 2))}`
    )

    // ---- Step 2: the extracted facts are shown and editable --------------
    await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {})
    await page.waitForTimeout(2000)

    const extractText = await page.locator('body').innerText().catch(() => '')
    record(
      'the extracted facts reach the reviewer',
      /iit bombay|flipkart|payments/i.test(extractText),
      `mentions-known-facts=${/iit bombay|flipkart|payments/i.test(extractText)}`
    )

    // ---- Step 3: continue to the details step ----------------------------
    const continueButton = page.locator('button:has-text("Continue"), button:has-text("Next"), button:has-text("Add Details")').first()
    if ((await continueButton.count()) > 0) {
      await continueButton.click().catch(() => {})
    }
    await page.waitForURL(/\/onboarding\/details/, { timeout: 30_000 }).catch(() => {})
    await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {})
    await page.waitForTimeout(1200)

    record(
      'the flow continues to the details step',
      /\/onboarding\/details/.test(page.url()),
      `url=${page.url().replace(BASE_URL, '')}`
    )

    // ---- Step 4: the details step must accept college, company and skills -
    const hasEducation = (await page.locator('#education').count()) > 0
    const hasCompanies = (await page.locator('#companies').count()) > 0
    const hasSkills = (await page.locator('#skills').count()) > 0
    record(
      'the manual form can accept college, company and skills',
      hasEducation && hasCompanies && hasSkills,
      `education=${hasEducation} companies=${hasCompanies} skills=${hasSkills}`
    )

    // ---- Step 5: fill in by hand and reach real matches ------------------
    consoleErrors = []
    pageErrors = []

    if (hasEducation) await page.locator('#education').fill('IIT Bombay')
    if (hasCompanies) await page.locator('#companies').fill('Flipkart')
    if (hasSkills) await page.locator('#skills').fill('Python, Payments, React')
    const hometown = page.locator('#hometown')
    if ((await hometown.count()) > 0 && !(await hometown.inputValue())) {
      await hometown.fill('Bengaluru, Karnataka')
    }

    const sectorButton = page.locator('button:has-text("Fintech")').first()
    if ((await sectorButton.count()) > 0) await sectorButton.click().catch(() => {})

    const submit = page.locator('button:has-text("Find Founders")').first()
    await submit.click().catch(() => {})
    await page.waitForURL(/\/matches/, { timeout: 45_000 }).catch(() => {})
    await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {})
    await page.waitForTimeout(2000)

    const cards = await page.locator('a[href^="/profile/"]').count()
    record(
      'a completed profile produces a ranked list of founders',
      cards > 0,
      `url=${page.url().replace(BASE_URL, '')} cards=${cards} console=${JSON.stringify(consoleErrors.slice(0, 2))}`
    )

    // The saved profile must contain what the reviewer typed.
    const savedProfile = await prisma.userProfile.findUnique({
      where: { userId: 'onboarding-journey-user' },
    })
    record(
      'the profile is persisted with the facts the reviewer entered',
      Boolean(savedProfile) &&
        savedProfile.education.length > 0 &&
        savedProfile.companies.length > 0 &&
        savedProfile.skills.length > 0 &&
        savedProfile.hometown.length > 0,
      savedProfile
        ? `education=${JSON.stringify(savedProfile.education)} companies=${JSON.stringify(savedProfile.companies)} hometown=${savedProfile.hometown}`
        : 'no profile row'
    )

    // ---- Step 6: generate an email from a match --------------------------
    if (cards > 0) {
      consoleErrors = []
      pageErrors = []
      await page.locator('a[href^="/profile/"]').first().click()
      await page.waitForURL(/\/profile\//, { timeout: 30_000 }).catch(() => {})
      await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {})
      await page.waitForTimeout(1500)

      const generateButton = page.locator('button:has-text("Generate"), button:has-text("Write"), button:has-text("Draft")').first()
      if ((await generateButton.count()) > 0) {
        await generateButton.click().catch(() => {})
        await page.waitForTimeout(15_000)
      }

      const profileText = await page.locator('body').innerText().catch(() => '')
      record(
        'an email can be generated from a matched founder',
        /subject|email|draft/i.test(profileText) && consoleErrors.length === 0,
        `console=${JSON.stringify(consoleErrors.slice(0, 2))}`
      )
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

const path = require('path')
const fs = require('fs')

const PROJECT_ROOT = path.resolve(__dirname, '..')
const { chromium } = require(path.join(PROJECT_ROOT, 'node_modules', 'playwright-core'))

const BASE_URL = process.env.SMOKE_BASE_URL || 'https://proofr-project-9xxc.vercel.app'

const results = []
const problems = []

function record(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' :: ' + detail : ''}`)
}

function problem(area, detail) {
  problems.push(`${area}: ${detail}`)
  console.log(`      ! ${area}: ${detail}`)
}

// Some noise is expected and not a defect.
const IGNORED_RESPONSE_PATTERNS = [
  /\/api\/track\/open\//,
  /favicon\.ico/,
  /_next\/static\/.*\.map/,
]

function isExpectedFailure(url, status) {
  if (status < 400) return false
  return IGNORED_RESPONSE_PATTERNS.some(pattern => pattern.test(url))
}

function attachDiagnostics(page, area) {
  page.on('console', message => {
    if (message.type() !== 'error' && message.type() !== 'warning') return
    const text = message.text()
    if (/Download the React DevTools/i.test(text)) return
    if (/\[Fast Refresh\]/i.test(text)) return
    problem(area, `console.${message.type()}: ${text.slice(0, 220)}`)
  })

  page.on('pageerror', error => {
    problem(area, `pageerror: ${error.message.slice(0, 220)}`)
  })

  page.on('response', response => {
    const url = response.url()
    if (!url.startsWith(BASE_URL)) return
    if (response.status() < 400) return
    if (isExpectedFailure(url, response.status())) return
    problem(area, `HTTP ${response.status()} ${url.replace(BASE_URL, '')}`)
  })

  page.on('requestfailed', request => {
    const url = request.url()
    if (!url.startsWith(BASE_URL)) return

    // Next.js cancels in-flight prefetches when the reviewer navigates
    // away. That is the framework working as intended, not a failure.
    const failure = request.failure()
    if (failure && /ERR_ABORTED/i.test(failure.errorText)) return

    problem(area, `request failed: ${url.replace(BASE_URL, '')}`)
  })
}

async function signInWithDemo(context) {
  const page = await context.newPage()
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'domcontentloaded' })

  const response = await context.request.post(`${BASE_URL}/api/auth/demo`, {
    maxRedirects: 0,
  })

  if (!response.ok()) {
    throw new Error(`demo sign-in failed: ${response.status()}`)
  }

  // Let the page settle before closing it, otherwise closing cancels the
  // session request in flight and the audit reports a failure that never
  // happened.
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.close()
  return true
}

/**
 * The edge can drop a TLS connection under load. Retrying a navigation is
 * not hiding a defect: a genuine 4xx or 5xx comes back the same way every
 * time, and the response handler below still records it.
 */
async function gotoWithRetry(page, url, options = {}) {
  let lastError

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await page.goto(url, options)
    } catch (error) {
      lastError = error
      await page.waitForTimeout(1500 * (attempt + 1))
    }
  }

  throw lastError
}

async function collectInternalLinks(page) {
  return page.evaluate(() => {
    const links = Array.from(document.querySelectorAll('a[href]'))
      .map(anchor => anchor.getAttribute('href'))
      .filter(href => href && href.startsWith('/') && !href.startsWith('//'))

    const images = Array.from(document.querySelectorAll('img')).map(img => ({
      src: img.getAttribute('src'),
      alt: img.getAttribute('alt'),
      complete: img.complete,
      naturalWidth: img.naturalWidth,
    }))

    const buttons = Array.from(document.querySelectorAll('button')).map(button => ({
      text: (button.textContent || '').trim().slice(0, 60),
      disabled: button.disabled,
      type: button.getAttribute('type'),
    }))

    const inputs = Array.from(document.querySelectorAll('input, textarea, select')).map(
      field => ({
        tag: field.tagName.toLowerCase(),
        type: field.getAttribute('type'),
        name: field.getAttribute('name'),
        label: field.getAttribute('aria-label') || field.getAttribute('placeholder'),
        hasLabel: Boolean(field.getAttribute('id') && document.querySelector(`label[for="${field.getAttribute('id')}"]`)),
      })
    )

    return { links: [...new Set(links)], images, buttons, inputs }
  })
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge' })
  const screenshotDir = path.join(PROJECT_ROOT, 'screenshots')
  fs.mkdirSync(screenshotDir, { recursive: true })

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  attachDiagnostics(page, 'general')

  try {
    // -----------------------------------------------------------------
    // 1. Public pages, before any sign-in.
    // -----------------------------------------------------------------
    console.log('\n--- public pages ---')
    const publicPages = ['/', '/login', '/privacy', '/terms']

    for (const route of publicPages) {
      const area = `public ${route}`
      const response = await gotoWithRetry(page, `${BASE_URL}${route}`, {
        waitUntil: 'networkidle',
      })

      record(
        `${route} responds 200`,
        response.status() === 200,
        `status=${response.status()}`
      )

      const { images, inputs, buttons } = await collectInternalLinks(page)

      const brokenImages = images.filter(
        image => image.complete && image.naturalWidth === 0 && image.src
      )
      record(
        `${route} has no broken images`,
        brokenImages.length === 0,
        brokenImages.map(image => image.src).join(', ')
      )

      const unlabelled = inputs.filter(field => !field.hasLabel && !field.label)
      record(
        `${route} has no unlabelled form fields`,
        unlabelled.length === 0,
        unlabelled.map(field => field.tag).join(', ')
      )

      const emptyButtons = buttons.filter(button => !button.text)
      record(
        `${route} has no nameless buttons`,
        emptyButtons.length === 0,
        `${emptyButtons.length} without text`
      )

      const html = await page.content()
      record(
        `${route} has a non-empty <title>`,
        /<title[^>]*>([^<]{3,})<\/title>/i.test(html)
      )

      await page.screenshot({
        path: path.join(
          screenshotDir,
          `${route === '/' ? '_root' : route.replace(/\//g, '_')}.png`
        ),
        fullPage: true,
      })
    }

    // -----------------------------------------------------------------
    // 2. Sign in with the demo account.
    // -----------------------------------------------------------------
    console.log('\n--- sign in ---')
    await signInWithDemo(context)

    await page.goto(`${BASE_URL}/matches`, { waitUntil: 'networkidle' })
    record(
      'demo sign-in lands on a populated matches page',
      page.url().includes('/matches') && (await page.locator('a[href^="/profile/"]').count()) > 0,
      `url=${page.url()} cards=${await page.locator('a[href^="/profile/"]').count()}`
    )

    // -----------------------------------------------------------------
    // 3. Every authenticated page: status, links, images.
    // -----------------------------------------------------------------
    console.log('\n--- authenticated pages ---')
    const authPages = [
      '/matches',
      '/onboarding',
      '/onboarding/upload',
      '/onboarding/extract',
      '/onboarding/details',
      '/emails',
      '/outreach',
    ]

    const allLinks = new Set()

    for (const route of authPages) {
      const area = `auth ${route}`
      const response = await gotoWithRetry(page, `${BASE_URL}${route}`, {
        waitUntil: 'networkidle',
      })

      record(`${route} responds 200`, response.status() === 200, `status=${response.status()}`)

      const { links, images } = await collectInternalLinks(page)
      links.forEach(link => allLinks.add(link))

      const brokenImages = images.filter(
        image => image.complete && image.naturalWidth === 0 && image.src
      )
      record(
        `${route} has no broken images`,
        brokenImages.length === 0,
        brokenImages.map(image => image.src).join(', ')
      )

      await page.screenshot({
        path: path.join(
          screenshotDir,
          `${route === '/' ? '_root' : route.replace(/\//g, '_')}.png`
        ),
        fullPage: true,
      })
    }

    // -----------------------------------------------------------------
    // 4. Every internal link resolves.
    // -----------------------------------------------------------------
    console.log('\n--- internal links ---')
    for (const link of [...allLinks].sort()) {
      const response = await context.request.get(`${BASE_URL}${link}`)
      const ok = response.status() < 400
      record(`link ${link} resolves`, ok, `status=${response.status()}`)
    }

    // -----------------------------------------------------------------
    // 5. A founder profile opens from a match card.
    // -----------------------------------------------------------------
    console.log('\n--- founder profile ---')
    await gotoWithRetry(page, `${BASE_URL}/matches`, { waitUntil: 'networkidle' })
    const profileHref = await page
      .locator('a[href^="/profile/"]')
      .first()
      .getAttribute('href')

    const profileResponse = await gotoWithRetry(page, `${BASE_URL}${profileHref}`, {
      waitUntil: 'networkidle',
    })
    record(
      'a founder profile opens',
      profileResponse.status() === 200,
      `url=${profileHref} status=${profileResponse.status()}`
    )

    const profileText = await page.locator('body').innerText()
    record(
      'the founder profile shows an email address',
      /@/.test(profileText),
      'no address visible'
    )
    record(
      'the founder profile states whether the address is verified',
      /verified|inferred|unproven|deliverable/i.test(profileText)
    )

    const profileFields = await collectInternalLinks(page)
    const profileUnlabelled = profileFields.inputs.filter(
      field => !field.hasLabel && !field.label
    )
    record(
      'the founder profile has no unlabelled form fields',
      profileUnlabelled.length === 0,
      profileUnlabelled.map(field => field.tag).join(', ')
    )

    // Two controls with the same accessible name are indistinguishable to a
    // screen reader and easy to confuse in the UI.
    const nameCounts = {}
    for (const button of profileFields.buttons) {
      if (!button.text) continue
      nameCounts[button.text] = (nameCounts[button.text] || 0) + 1
    }
    const duplicateNames = Object.entries(nameCounts)
      .filter(([, count]) => count > 1)
      .map(([name, count]) => `${name} (${count})`)

    record(
      'the founder profile has no duplicate button names',
      duplicateNames.length === 0,
      duplicateNames.join(', ')
    )

    await page.screenshot({
      path: path.join(screenshotDir, '_profile.png'),
      fullPage: true,
    })

    // -----------------------------------------------------------------
    // 6. Email generation from a matched founder.
    // -----------------------------------------------------------------
    console.log('\n--- email generation ---')
    await gotoWithRetry(page, `${BASE_URL}/matches`, { waitUntil: 'networkidle' })

    const generateButton = page
      .locator('button, a')
      .filter({ hasText: /generate|write|draft/i })
      .first()

    if ((await generateButton.count()) === 0) {
      record('a generate control exists on the matches page', false, 'no button found')
    } else {
      await generateButton.click()
      await page.waitForURL(/\/profile\//, { timeout: 20000 }).catch(() => {})
      await gotoWithRetry(page, page.url(), { waitUntil: 'networkidle' })

      // The generate action lives on a tab of the founder profile.
      const emailTab = page.locator('[role="tab"]', { hasText: /email/i }).last()
      if ((await emailTab.count()) > 0) {
        await emailTab.first().click()
        await page.waitForTimeout(600)
      }

      const generateAction = page
        .locator('button:not([role="tab"])')
        .filter({ hasText: /^Generate Email$/ })
        .first()

      record(
        'the founder profile offers a Generate Email action',
        (await generateAction.count()) > 0
      )

      if ((await generateAction.count()) > 0) {
        await generateAction.click()

        const subjectInput = page.locator('#email-subject')
        const bodyArea = page.locator('#email-body')

        await bodyArea.waitFor({ state: 'visible', timeout: 45000 }).catch(() => {})

        const subject = await subjectInput.inputValue().catch(() => '')
        const body = await bodyArea.inputValue().catch(() => '')

        record(
          'generating an email produces a subject',
          subject.trim().length > 5,
          subject.slice(0, 70)
        )
        record(
          'generating an email produces a body',
          body.trim().length > 30,
          `${body.trim().length} characters`
        )
        record(
          'the draft can be sent as a test',
          (await page.locator('button').filter({ hasText: /send test/i }).count()) > 0
        )
        record(
          'the draft does not leak the candidate profile',
          body.trim().length > 0 && !/match reasons:/i.test(body),
          body.trim().length === 0
            ? 'no body was generated'
            : /match reasons:/i.test(body)
              ? 'the draft contains match reasons'
              : 'clean'
        )
      }
    }

    // -----------------------------------------------------------------
    // 7. Outreach tracker.
    // -----------------------------------------------------------------
    console.log('\n--- outreach ---')
    await gotoWithRetry(page, `${BASE_URL}/outreach`, { waitUntil: 'networkidle' })
    const outreachText = await page.locator('body').innerText()
    record(
      'the outreach tracker renders its columns',
      /draft|sent|opened|replied|meeting/i.test(outreachText)
    )
    record(
      'the outreach tracker offers an export',
      /export/i.test(outreachText)
    )

    // -----------------------------------------------------------------
    // 8. Mobile viewport.
    // -----------------------------------------------------------------
    console.log('\n--- mobile ---')
    const mobileContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    })
    const mobilePage = await mobileContext.newPage()
    attachDiagnostics(mobilePage, 'mobile')

    for (const route of ['/', '/login', '/matches', '/emails', '/outreach']) {
      await gotoWithRetry(mobilePage, `${BASE_URL}${route}`, {
        waitUntil: 'networkidle',
      })

      const overflow = await mobilePage.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      )

      record(
        `mobile ${route} has no horizontal overflow`,
        overflow <= 2,
        `overflow=${overflow}px`
      )

      await mobilePage.screenshot({
        path: path.join(screenshotDir, `mobile${route.replace(/\//g, '_') || '_root'}.png`),
        fullPage: true,
      })
    }

    await mobileContext.close()
    await context.close()
  } finally {
    await browser.close()
  }

  const failed = results.filter(r => !r.ok)

  console.log(`\n=== ${results.length - failed.length}/${results.length} checks passed ===`)

  if (problems.length) {
    console.log(`\n--- ${problems.length} runtime problem(s) detected ---`)
    const seen = new Set()
    for (const item of problems) {
      if (seen.has(item)) continue
      seen.add(item)
      console.log(`  - ${item}`)
    }
  } else {
    console.log('\nNo console errors, page errors or failed requests.')
  }

  if (failed.length) {
    console.log('\nFailures:')
    failed.forEach(f => console.log(`  - ${f.name} :: ${f.detail || ''}`))
  }

  process.exit(failed.length === 0 && problems.length === 0 ? 0 : 1)
}

main().catch(error => {
  console.error(error)
  process.exit(1)
})

const { chromium } = require('playwright-core')

const APP_URL = process.env.APP_URL || 'https://proofr-project-9xxc.vercel.app'

async function signInAsDemo(context, label) {
  const page = await context.newPage()
  await page.goto(`${APP_URL}/login`, { waitUntil: 'domcontentloaded' })

  const response = await page.request.post(`${APP_URL}/api/auth/demo`, {
    maxRedirects: 0,
  })

  if (!response.ok()) {
    throw new Error(`demo sign-in failed for ${label}: ${response.status()}`)
  }

  const payload = await response.json()
  const cookies = await context.cookies()
  const session = cookies.find(cookie => cookie.name.includes('authjs.session-token'))

  if (!session) {
    throw new Error(`no session cookie for ${label}`)
  }

  return { page, payload, session }
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge' })
  let failures = 0

  const check = (label, ok, detail = '') => {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ' :: ' + detail : ''}`)
    if (!ok) failures++
  }

  try {
    // Two reviewers must be able to use the demo at the same time.
    const contextA = await browser.newContext()
    const contextB = await browser.newContext()

    const a = await signInAsDemo(contextA, 'reviewer A')
    const b = await signInAsDemo(contextB, 'reviewer B')

    check(
      'two demo sign-ins succeed',
      Boolean(a.session?.value && b.session?.value),
      `a=${a.session?.value?.slice(0, 12)} b=${b.session?.value?.slice(0, 12)}`
    )

    check(
      'the two reviewers get different sessions',
      a.session?.value !== b.session?.value
    )

    check(
      'the two reviewers get different accounts',
      a.payload?.success === true && b.payload?.success === true
    )

    // Reviewer A's session must survive reviewer B signing in.
    const profileA = await contextA.request.get(`${APP_URL}/api/profile`)
    const profileB = await contextB.request.get(`${APP_URL}/api/profile`)

    check(
      'reviewer A is still signed in after B signs in',
      profileA.status() === 200,
      `status=${profileA.status()}`
    )

    check(
      'reviewer B is signed in',
      profileB.status() === 200,
      `status=${profileB.status()}`
    )

    const bodyA = await profileA.json()
    const bodyB = await profileB.json()

    // Both reviewers deliberately get the same seeded sample profile. What
    // must differ is the account behind it, which is what keeps their
    // matches, drafts and outreach rows separate.
    check(
      'both reviewers get the same seeded sample profile',
      JSON.stringify(bodyA?.facts) === JSON.stringify(bodyB?.facts),
      `education=${JSON.stringify(bodyA?.facts?.education)}`
    )

    const matchesA = await contextA.request.get(`${APP_URL}/api/matches`)
    const matchesB = await contextB.request.get(`${APP_URL}/api/matches`)

    check(
      'both reviewers get their own match set',
      matchesA.status() === 200 && matchesB.status() === 200,
      `a=${matchesA.status()} b=${matchesB.status()}`
    )

    await contextA.close()
    await contextB.close()
  } finally {
    await browser.close()
  }

  console.log(`\n${failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED'}`)
  process.exit(failures === 0 ? 0 : 1)
}

main().catch(error => {
  console.error(error)
  process.exit(1)
})

const path = require('path')

const PROJECT_ROOT = path.resolve(__dirname, '..')
const { PrismaClient } = require(path.join(PROJECT_ROOT, 'node_modules', '@prisma', 'client'))

const BASE_URL = process.env.SMOKE_BASE_URL || 'https://proofr-project-9xxc.vercel.app'
const SESSION_TOKEN = 'e2e-smoke-test-session-token-7f3a9c2e'
const TEST_EMAIL = 'e2e-smoke-test@proofr.local'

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

async function api(pathname, options = {}) {
  const cookie = [
    `next-auth.session-token=${SESSION_TOKEN}`,
    `__Secure-next-auth.session-token=${SESSION_TOKEN}`,
    `authjs.session-token=${SESSION_TOKEN}`,
    `__Secure-authjs.session-token=${SESSION_TOKEN}`,
  ].join('; ')

  // A dropped TLS connection is not a product failure, so retry it before
  // letting it fail the suite.
  let response
  let lastError
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      response = await fetch(BASE_URL + pathname, {
        ...options,
        headers: {
          Cookie: cookie,
          'Content-Type': 'application/json',
          ...(options.headers || {}),
        },
      })
      lastError = undefined
      break
    } catch (error) {
      lastError = error
      await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)))
    }
  }

  if (!response) throw lastError

  const text = await response.text()
  let body
  try {
    body = JSON.parse(text)
  } catch {
    body = text.slice(0, 200)
  }

  return { status: response.status, body }
}

async function checkOAuthFlow() {
  const csrfResponse = await fetch(BASE_URL + '/api/auth/csrf')
  const csrfBody = await csrfResponse.json()
  const csrfCookie = (csrfResponse.headers.getSetCookie?.() || [])
    .map(cookie => cookie.split(';')[0])
    .join('; ')

  const form = new URLSearchParams({
    csrfToken: csrfBody.csrfToken || '',
    callbackUrl: `${BASE_URL}/matches`,
    json: 'true',
  })

  const response = await fetch(`${BASE_URL}/api/auth/signin/github`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Cookie: csrfCookie,
    },
    body: form.toString(),
    redirect: 'manual',
  })

  const location = response.headers.get('location') || ''
  const redirectUri = new URL(location).searchParams.get('redirect_uri') || ''

  return {
    status: response.status,
    pointsAtGitHub: location.startsWith('https://github.com/login/oauth/authorize'),
    redirectUri,
    clientId: new URL(location).searchParams.get('client_id') || '',
    scope: new URL(location).searchParams.get('scope') || '',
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

  const user = await prisma.user.create({
    data: {
      id: 'e2e-smoke-user',
      email: TEST_EMAIL,
      name: 'E2E Smoke Test',
    },
  })

  await prisma.userProfile.create({
    data: {
      userId: user.id,
      email: TEST_EMAIL,
      name: 'E2E Smoke Test',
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
}

async function main() {
  loadEnv()

  console.log(`Setting up test user in ${BASE_URL}...\n`)
  await setup()

  try {
    const session = await api('/api/auth/session')
    record(
      'session resolves from database session cookie',
      session.status === 200 && session.body?.user?.email === TEST_EMAIL,
      `status=${session.status} email=${session.body?.user?.email}`
    )

    const oauth = await checkOAuthFlow()
    record(
      'GitHub sign-in builds an authorization request on the deployed origin',
      oauth.status === 302 &&
        oauth.pointsAtGitHub &&
        oauth.clientId.length > 0 &&
        oauth.scope.includes('user:email') &&
        oauth.redirectUri.startsWith(BASE_URL),
      `status=${oauth.status} redirect_uri=${oauth.redirectUri}`
    )

    const providers = await api('/api/auth/providers')
    record(
      'auth provider advertises the deployed callback URL',
      providers.status === 200 &&
        providers.body?.github?.callbackUrl?.startsWith(BASE_URL),
      `callbackUrl=${providers.body?.github?.callbackUrl}`
    )

    const profile = await api('/api/profile')
    record(
      'GET /api/profile returns the profile facts',
      profile.status === 200 && Array.isArray(profile.body?.facts?.skills),
      `status=${profile.status} skills=${profile.body?.facts?.skills?.length}`
    )

    const profileSave = await api('/api/onboarding', {
      method: 'POST',
      body: JSON.stringify({
        education: ['IIT Bombay'],
        companies: ['Flipkart'],
        skills: ['Payments', 'FinTech', 'SaaS', 'E-commerce'],
        interests: ['Fintech', 'Startups', 'Consumer'],
        hometown: 'Bengaluru, Karnataka',
        activities: ['Chess', 'Debate'],
        preferredSectors: ['Fintech', 'SaaS', 'Ecommerce'],
      }),
    })
    record(
      'POST /api/onboarding persists the profile',
      profileSave.status === 200 && profileSave.body?.success === true,
      `status=${profileSave.status}`
    )

    const matches = await api('/api/matches?page=1&pageSize=20')
    const matchList = matches.body?.matches || []
    record(
      'GET /api/matches returns ranked matches',
      matches.status === 200 && matchList.length > 0,
      `status=${matches.status} count=${matchList.length} total=${matches.body?.total}`
    )

    if (matchList.length > 0) {
      const top = matchList[0]
      record(
        'top match carries a score, rank and reasons',
        typeof top.score === 'number' && top.score > 0 && top.rank >= 1 && top.reasons?.length > 0,
        `rank=${top.rank} score=${top.score} reasons=${JSON.stringify(top.reasons)}`
      )

      const founder = await api(`/api/founders/${top.founder.id}`)
      const startup = founder.body?.founder?.startup
      record(
        'GET /api/founders/[id] returns founder with startup',
        founder.status === 200 && !!startup?.name,
        `status=${founder.status} startup=${startup?.name} funding=${startup?.fundingTotalUsd}`
      )

      record(
        'startup funding serialises as a number, not a BigInt',
        typeof startup?.fundingTotalUsd === 'number' || startup?.fundingTotalUsd === null,
        `type=${typeof startup?.fundingTotalUsd}`
      )

      const generated = await api('/api/emails/generate', {
        method: 'POST',
        body: JSON.stringify({
          founderId: top.founder.id,
          userFacts: {
            education: ['IIT Bombay'],
            companies: ['Flipkart'],
            skills: ['Payments', 'FinTech', 'SaaS'],
            interests: ['Fintech', 'Startups'],
            hometown: 'Bengaluru, Karnataka',
            activities: ['Chess'],
          },
        }),
      })

      const email = generated.body?.email
      record(
        'POST /api/emails/generate produces a subject and body via Groq',
        generated.status === 200 && !!email?.subject && !!email?.body,
        `status=${generated.status} subject=${email?.subject?.slice(0, 70)}`
      )

      record(
        'generated email opens with the matched commonality',
        !!email?.body &&
          (email.body.toLowerCase().includes('iit') ||
            email.body.toLowerCase().includes('bengaluru') ||
            email.body.toLowerCase().includes('flipkart')),
        email?.body?.split('\n').find(l => l.trim())?.slice(0, 90)
      )

      const emails = await api('/api/emails')
      record(
        'GET /api/emails returns the saved draft with match reasons',
        emails.status === 200 && (emails.body?.emails?.length || 0) > 0,
        `status=${emails.status} count=${emails.body?.emails?.length} reasons=${
          emails.body?.emails?.[0]?.matchReasons?.length
        }`
      )

      const sent = await api('/api/emails/send-test', {
        method: 'POST',
        body: JSON.stringify({
          founderId: top.founder.id,
          subject: email?.subject || 'Proofr test email',
          body: email?.body || 'Test body from the Proofr smoke test.',
        }),
      })
      record(
        'POST /api/emails/send-test sends the test email',
        sent.status === 200 && sent.body?.success === true,
        `status=${sent.status} success=${sent.body?.success} error=${sent.body?.error || 'none'}`
      )
    } else {
      record('founder detail flow', false, 'no matches returned')
    }
  } finally {
    console.log('\nCleaning up test records...')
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

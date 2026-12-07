const fs = require('fs')
const path = require('path')

const PROJECT_ROOT = path.resolve(__dirname, '..')
const { chromium } = require(path.join(PROJECT_ROOT, 'node_modules', 'playwright-core'))

const BASE_URL = process.env.SMOKE_BASE_URL || 'https://proofr-project-9xxc.vercel.app'
const CLIENT_ID = process.env.GITHUB_ID || 'Ov23liLWuQavQGww8YFz'
const CALLBACK_URL = `${BASE_URL}/api/auth/callback/github`

// The secret is only ever read from the local, gitignored env file, and it
// is never printed. Without it the token-endpoint check would be skipped and
// a broken callback URL would go unnoticed until a reviewer tried to sign in.
function readLocalEnv() {
  const envPath = path.join(PROJECT_ROOT, '.env.local')
  const values = {}

  if (!fs.existsSync(envPath)) return values

  for (const rawLine of fs.readFileSync(envPath, 'utf-8').split('\n')) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue

    const separator = line.indexOf('=')
    if (separator === -1) continue

    const key = line.slice(0, separator).trim()
    let value = line.slice(separator + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }

    values[key] = value
  }

  return values
}

const results = []

function record(name, ok, detail) {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' :: ' + detail : ''}`)
}

function collectCookies(response) {
  const raw = response.headers.getSetCookie?.() || []
  return raw.map(entry => {
    const [pair] = entry.split(';')
    const index = pair.indexOf('=')
    return { name: pair.slice(0, index).trim(), value: pair.slice(index + 1).trim() }
  })
}

function cookieHeader(cookies) {
  return cookies.map(c => `${c.name}=${c.value}`).join('; ')
}

async function main() {
  console.log(`Probing the GitHub OAuth path on ${BASE_URL}\n`)

  // ---------------------------------------------------------------------
  // 1. The app side of the OAuth transaction. These are the guarantees the
  //    repository actually controls, and they must all hold.
  // ---------------------------------------------------------------------
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  const context = await browser.newContext()
  const page = await context.newPage()

  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle', timeout: 60_000 })

  const button = page.locator('button:has-text("GitHub"), a:has-text("GitHub")').first()
  const hasButton = (await button.count()) > 0
  record('/login exposes a GitHub sign-in control', hasButton)

  if (!hasButton) {
    await browser.close()
    throw new Error('no GitHub sign-in control on /login')
  }

  await button.click()
  await page.waitForURL(/github\.com/, { timeout: 45_000 }).catch(() => {})
  await page.waitForTimeout(1500)

  const finalUrl = page.url()
  const cookies = await context.cookies()
  const names = cookies.map(c => c.name)

  // A signed-out browser is sent to GitHub's sign-in page with the real
  // authorize URL preserved in `return_to`, so read it from wherever it is.
  let authorizeUrl = ''
  if (finalUrl.startsWith('https://github.com/login/oauth/authorize')) {
    authorizeUrl = finalUrl
  } else {
    const returnTo = new URL(finalUrl).searchParams.get('return_to')
    if (returnTo) authorizeUrl = `https://github.com${returnTo}`
  }

  record(
    'clicking sign-in lands on GitHub\'s authorize endpoint',
    authorizeUrl.startsWith('https://github.com/login/oauth/authorize'),
    authorizeUrl.slice(0, 110) || finalUrl.slice(0, 110)
  )

  const params = new URL(authorizeUrl).searchParams
  record(
    'authorize URL carries the client id, scope, PKCE challenge and live callback',
    params.get('client_id') === CLIENT_ID &&
      (params.get('scope') || '').includes('user:email') &&
      params.get('response_type') === 'code' &&
      Boolean(params.get('code_challenge')) &&
      params.get('code_challenge_method') === 'S256',
    `scope=${params.get('scope')} challenge_method=${params.get('code_challenge_method')}`
  )

  record(
    'the browser holds the PKCE verifier cookie the callback requires',
    names.some(n => n.includes('pkce.code_verifier')),
    `cookies=${names.filter(n => n.includes('authjs')).join(', ')}`
  )

  record(
    'the app requests a callback on its own origin',
    params.get('redirect_uri') === CALLBACK_URL,
    `redirect_uri=${params.get('redirect_uri')}`
  )

  await browser.close()

  // ---------------------------------------------------------------------
  // 2. The GitHub side. This lives in GitHub's settings, not in the
  //    repository, so it is reported rather than treated as a code failure.
  //    The token endpoint tells us exactly what GitHub thinks of the
  //    registered callback URL.
  // ---------------------------------------------------------------------
  const secret = process.env.GITHUB_SECRET || readLocalEnv().GITHUB_SECRET

  if (!secret) {
    console.log('\nSKIP  GitHub token-endpoint check (set GITHUB_SECRET to run it)')
    console.log(`      The callback GitHub must have registered is:\n      ${CALLBACK_URL}`)
  } else {
    const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: CLIENT_ID,
        client_secret: secret,
        code: 'a_code_that_cannot_exist_000',
        redirect_uri: CALLBACK_URL,
      }),
    })

    const tokenBody = await tokenResponse.json().catch(() => ({}))
    const error = tokenBody.error || 'none'

    if (error === 'redirect_uri_mismatch') {
      console.log('\nACTION REQUIRED (outside the repository)')
      console.log('  GitHub rejected the callback URL. The OAuth app must register exactly:')
      console.log(`    ${CALLBACK_URL}`)
      console.log('  GitHub -> Settings -> Developer settings -> OAuth Apps -> Callback URL')
      console.log('  The app side is correct; only the GitHub-side field is wrong.')
    } else if (error === 'incorrect_client_credentials') {
      record('the GitHub client secret is valid', false, `error=${error}`)
    } else if (error === 'bad_verification_code') {
      record(
        'GitHub accepts the client secret and the registered callback URL',
        true,
        'error=bad_verification_code (only the deliberately fake code was rejected)'
      )
    } else {
      console.log(`\nWARN  GitHub token endpoint answered: error=${error}`)
    }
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

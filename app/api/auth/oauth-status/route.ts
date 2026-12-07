export const dynamic = 'force-dynamic'

const CLIENT_ID = process.env.GITHUB_ID
const CLIENT_SECRET = process.env.GITHUB_SECRET

// The result is cached because it changes only when the OAuth app's settings
// change, and because it costs a request to GitHub.
const CACHE_TTL_MS = 30 * 60 * 1000

type ProbeResult = {
  ok: boolean
  reason: 'ok' | 'redirect_uri_mismatch' | 'incorrect_client_credentials' | 'unknown'
  callbackUrl: string
  checkedAt: string
}

let cache: { value: ProbeResult; expiresAt: number } | null = null

function resolveCallbackUrl(request: Request): string {
  const configured = process.env.NEXTAUTH_URL?.trim()
  if (configured) {
    return `${configured.replace(/\/$/, '')}/api/auth/callback/github`
  }

  const forwardedHost = request.headers.get('x-forwarded-host')
  const host = forwardedHost || request.headers.get('host')
  const proto = request.headers.get('x-forwarded-proto') || 'https'
  if (!host) return ''
  return `${proto}://${host}/api/auth/callback/github`
}

async function probeGitHub(callbackUrl: string): Promise<ProbeResult> {
  const checkedAt = new Date().toISOString()

  if (!CLIENT_ID || !CLIENT_SECRET || !callbackUrl) {
    // Nothing to check against, so do not warn the user about anything.
    return { ok: true, reason: 'unknown', callbackUrl, checkedAt }
  }

  try {
    const response = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        code: 'proofr_status_probe_code_that_cannot_exist',
        redirect_uri: callbackUrl,
      }),
    })

    const body = await response.json().catch(() => ({}))
    const error = typeof body?.error === 'string' ? body.error : ''

    if (error === 'redirect_uri_mismatch') {
      return { ok: false, reason: 'redirect_uri_mismatch', callbackUrl, checkedAt }
    }
    if (error === 'incorrect_client_credentials') {
      return { ok: false, reason: 'incorrect_client_credentials', callbackUrl, checkedAt }
    }
    if (error === 'bad_verification_code') {
      // GitHub accepted the credentials and the registered callback URL, and
      // only rejected the deliberately fake code. That is the healthy state.
      return { ok: true, reason: 'ok', callbackUrl, checkedAt }
    }

    return { ok: true, reason: 'unknown', callbackUrl, checkedAt }
  } catch {
    // A failed probe must never make the sign-in look broken.
    return { ok: true, reason: 'unknown', callbackUrl, checkedAt }
  }
}

export async function GET(request: Request) {
  const callbackUrl = resolveCallbackUrl(request)

  if (cache && cache.expiresAt > Date.now()) {
    return Response.json(cache.value, {
      headers: { 'Cache-Control': 'private, max-age=60' },
    })
  }

  const value = await probeGitHub(callbackUrl)
  cache = { value, expiresAt: Date.now() + CACHE_TTL_MS }

  return Response.json(value, {
    headers: { 'Cache-Control': 'private, max-age=60' },
  })
}

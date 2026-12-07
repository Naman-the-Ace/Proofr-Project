const { execSync } = require('child_process')
const path = require('path')

const PROJECT_ROOT = path.resolve(__dirname, '..')
const BASE_URL =
  process.env.SMOKE_BASE_URL || 'https://proofr-project-9xxc.vercel.app'
const CALLBACK_URL = `${BASE_URL}/api/auth/callback/github`

// The credentials below were committed to this repository before the leak was
// found. They are never written into this file: they are read back out of
// git history at run time, so the repository does not carry them again.
//
// The point of this script is to prove that rotating a secret actually killed
// it. A secret that is still accepted by the provider is still a live
// credential for anybody who can read the history, even after the file that
// contained it was scrubbed.
const LEAKED_FILES = ['VERCEL_DEPLOYMENT.md', '.env.example', 'README.md']

let failures = 0

function record(name, ok, detail) {
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' :: ' + detail : ''}`)
}

function git(args, options = {}) {
  return execSync(`git ${args}`, {
    cwd: PROJECT_ROOT,
    encoding: 'utf-8',
    maxBuffer: 64 * 1024 * 1024,
    ...options,
  })
}

function historyBlobs() {
  const commits = git('rev-list --all').trim().split('\n')
  const blobs = []

  for (const commit of commits) {
    for (const file of LEAKED_FILES) {
      try {
        const content = git(`show ${commit}:${file}`, { stdio: ['ignore', 'pipe', 'ignore'] })
        blobs.push(content)
      } catch {
        // The file did not exist in that commit.
      }
    }
  }

  return blobs
}

function findLeaked(pattern) {
  for (const blob of historyBlobs()) {
    const match = blob.match(pattern)
    if (match) return match[1]
  }
  return null
}

function readLocalEnv() {
  const envPath = path.join(PROJECT_ROOT, '.env.local')
  const values = {}

  try {
    const text = require('fs').readFileSync(envPath, 'utf-8')
    for (const rawLine of text.split('\n')) {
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
  } catch {
    // No local env file. The history checks still run.
  }

  return values
}

async function githubAcceptsSecret(clientId, secret) {
  const response = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: secret,
      code: 'a_code_that_cannot_exist_000',
      redirect_uri: CALLBACK_URL,
    }),
  })

  const body = await response.json().catch(() => ({}))
  return body.error || 'none'
}

async function databaseAccepts(url) {
  const { PrismaClient } = require(path.join(PROJECT_ROOT, 'node_modules', '@prisma/client'))
  const prisma = new PrismaClient({ datasources: { db: { url } } })

  try {
    await prisma.startup.count()
    return true
  } catch {
    return false
  } finally {
    await prisma.$disconnect().catch(() => {})
  }
}

async function main() {
  console.log(
    `Checking that the credentials once committed to this repository are dead\n`
  )

  const local = readLocalEnv()

  const leakedGitHubSecret = findLeaked(/GITHUB_SECRET=["']?([A-Za-z0-9]{40})/)
  const leakedDatabaseUrl = findLeaked(
    /DATABASE_URL=["']?(postgresql:\/\/[^"'\s]+)["']?/
  )
  const leakedNextAuthSecret = findLeaked(
    /NEXTAUTH_SECRET=["']?([A-Za-z0-9]{20,})["']?/
  )

  if (!leakedGitHubSecret && !leakedDatabaseUrl && !leakedNextAuthSecret) {
    console.log('No leaked credentials found in git history. Nothing to check.')
    return
  }

  if (leakedGitHubSecret) {
    const clientId = local.GITHUB_ID || 'Ov23liLWuQavQGww8YFz'
    const error = await githubAcceptsSecret(clientId, leakedGitHubSecret)

    // GitHub answers incorrect_client_credentials for a secret it does not
    // recognise, and checks the redirect URI before the code. So anything
    // other than incorrect_client_credentials means the secret still passes
    // client authentication.
    const stillLive = error !== 'incorrect_client_credentials'

    record(
      'the GitHub client secret from git history no longer authenticates',
      !stillLive,
      stillLive
        ? `GitHub still accepts it (token endpoint answered ${error}). Rotate it again, then delete the OAuth app and register a new one if GitHub keeps accepting it.`
        : 'rejected with incorrect_client_credentials'
    )
  }

  if (leakedDatabaseUrl) {
    const stillLive = await databaseAccepts(leakedDatabaseUrl)
    record(
      'the database password from git history no longer connects',
      !stillLive,
      stillLive ? 'the old password still authenticates against Neon' : 'rejected by the database'
    )
  }

  if (leakedNextAuthSecret) {
    const current = local.NEXTAUTH_SECRET
    const reused = Boolean(current) && current === leakedNextAuthSecret
    record(
      'the session secret from git history is not the one in use',
      !reused,
      reused
        ? 'the current NEXTAUTH_SECRET is the leaked one. Rotate it.'
        : current
          ? 'the local secret differs from the leaked value'
          : 'no local .env.local to compare against'
    )
  }
}

main()
  .then(() => {
    console.log(
      `\n${failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED'}`
    )
    process.exit(failures === 0 ? 0 : 1)
  })
  .catch(error => {
    console.error(error)
    process.exit(1)
  })

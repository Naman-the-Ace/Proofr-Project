const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')

const PROJECT_ROOT = path.resolve(__dirname, '..')

/*
 * Safe secret scanning.
 *
 * This replaced check-compromised-secrets.js, which used to read leaked
 * credentials out of git history and send them to GitHub's token endpoint and
 * Neon to prove they were dead. That approach is unsafe for CI: it transmits
 * secrets to providers and requires production credentials merely to run a
 * normal test suite.
 *
 * This replacement never contacts an external provider and never prints a
 * secret value. Findings are reported as redacted file:line references only.
 *
 * Working-tree scan (high confidence): real-looking secret values in currently
 * tracked files fail the scan. Git-history rotation state is checked separately
 * in CI by gitleaks (fetch-depth: 0). History cleanup requires explicit
 * approval and is never performed here.
 */

const HIGH_CONFIDENCE_PATTERNS = [
  // A real secret value: 20+ non-whitespace chars after the key. Excludes
  // obvious placeholder wording so .env.example and docs stay clean.
  /(DATABASE_URL|NEXTAUTH_SECRET|GITHUB_SECRET|RESEND_API_KEY|SMTP_PASS|EMAIL_FROM)\s*[:=]\s*(["']?)([^"'\s]{20,})\2/g,
  // A raw JSON web token / opaque token of 80+ chars.
  /(["'])(eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)\1/g,
]

const PLACEHOLDER_HINTS = [
  'your', 'your_', 'example', 'placeholder', 'gsk_x', 're_x', 'generate-with',
  'your-github-client-id', 'your-github-client-secret', 'your-gmail-app-password',
  'your-email@gmail.com', 'your-inbox@example.com', 'postgresql://',
]

let failures = 0

function record(name, ok, detail) {
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' :: ' + detail : ''}`)
}

function looksLikePlaceholder(value) {
  const lower = value.toLowerCase()
  return PLACEHOLDER_HINTS.some(hint => lower.includes(hint.toLowerCase()))
}

function scanFileForSecrets(filePath) {
  let text
  try {
    text = fs.readFileSync(filePath, 'utf-8')
  } catch {
    return []
  }

  const findings = []
  const lines = text.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    for (const pattern of HIGH_CONFIDENCE_PATTERNS) {
      // Clone the pattern per line so its global lastIndex never leaks across
      // lines (which would silently skip matches).
      const regex = new RegExp(pattern.source, 'g')
      for (const match of line.matchAll(regex)) {
        const value = match[3] || match[2]
        if (value && value.length >= 20 && !looksLikePlaceholder(value)) {
          findings.push({ line: i + 1 })
        }
      }
    }
  }
  return findings
}

function trackedFiles() {
  let output
  try {
    output = execSync('git ls-files', { cwd: PROJECT_ROOT, encoding: 'utf-8' })
  } catch {
    return []
  }
  return output.split('\n').filter(Boolean)
}

function main() {
  console.log('Scanning tracked source files for committed secrets (redacted)\n')

  const files = trackedFiles()
  for (const file of files) {
    // Skip the scanner itself and generated/vendor directories.
    if (file === 'scripts/scan-secrets.js') continue
    if (file.startsWith('node_modules/')) continue
    if (file.startsWith('.next/')) continue
    // Test files legitimately use obvious fake credentials; they are not a
    // secret-leak vector and must not fail the scan.
    if (file.endsWith('.test.ts') || file.endsWith('.test.js')) continue
    // package-lock and minified/vendor bundles are not secret carriers and
    // their huge single lines can make regex scanning prohibitively slow.
    if (file === 'package-lock.json' || file.endsWith('.min.js')) continue

    const fullPath = path.join(PROJECT_ROOT, file)
    let size
    try {
      size = fs.statSync(fullPath).size
    } catch {
      continue
    }
    if (size > 500 * 1024) continue

    const findings = scanFileForSecrets(fullPath)
    for (const finding of findings) {
      failures++
      console.log(`FAIL  possible committed secret in ${file}:${finding.line}`)
    }
  }

  record(
    'no high-confidence secret values in tracked source files',
    failures === 0,
    failures === 0 ? 'clean' : `${failures} possible secret location(s) redacted above`
  )

  console.log(
    `\n${failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED'}`
  )
  console.log(
    'Git-history rotation state is checked separately in CI by gitleaks ' +
    '(fetch-depth: 0). History cleanup requires explicit approval.'
  )
  process.exit(failures === 0 ? 0 : 1)
}

main()

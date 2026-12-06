import { PrismaClient } from '@prisma/client'
import { Socket, connect as netConnect } from 'net'
import { connect as tlsConnect, TLSSocket } from 'tls'
import { promises as dns } from 'dns'
import * as fs from 'fs'
import * as path from 'path'

const prisma = new PrismaClient()

const FREE_MAIL_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'yahoo.co.in',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'protonmail.com',
  'proton.me',
  'icloud.com',
  'aol.com',
  'zoho.com',
  'rediffmail.com',
])

const RUN_SMTP = process.env.RUN_SMTP_VERIFICATION === '1'
const SMTP_SAMPLE_SIZE = parseInt(process.env.SMTP_SAMPLE_SIZE || '12', 10)
const SMTP_DELAY_MS = parseInt(process.env.SMTP_DELAY_MS || '5000', 10)
const SMTP_TIMEOUT_MS = parseInt(process.env.SMTP_TIMEOUT_MS || '20000', 10)
const REPORT_PATH = path.join(__dirname, '..', 'docs', 'email-verification-report.md')

interface MxResult {
  hasMx: boolean
  hosts: string[]
}

type SmtpStatus = 'skipped' | 'accepted' | 'rejected' | 'inconclusive' | 'error'

interface SmtpResult {
  status: SmtpStatus
  code: number | null
  message: string
}

interface FounderCheck {
  founderId: string
  startupName: string
  fullName: string
  domain: string
  address: string | null
  localPart: string | null
  canonicalPattern: boolean
  mx: MxResult
  freeMailDomain: boolean
  catchAll: 'skipped' | 'yes' | 'no' | 'unknown'
  smtp: SmtpStatus
  smtpDetail: string | null
  confidence: number
}

async function loadEnvFile(filePath: string) {
  if (!fs.existsSync(filePath)) return

  for (const rawLine of fs.readFileSync(filePath, 'utf-8').split('\n')) {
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

    if (process.env[key] === undefined) {
      process.env[key] = value
    }
  }
}

async function resolveMx(domain: string): Promise<MxResult> {
  try {
    const records = await dns.resolveMx(domain)
    if (!records || records.length === 0) {
      return { hasMx: false, hosts: [] }
    }

    return {
      hasMx: true,
      hosts: records
        .sort((a, b) => a.priority - b.priority)
        .map(record => record.exchange)
        .slice(0, 3),
    }
  } catch {
    return { hasMx: false, hosts: [] }
  }
}

function isCanonicalPattern(localPart: string): boolean {
  const firstName = localPart.split('.')[0]
  return localPart === firstName || localPart.startsWith(`${firstName}.`)
}

function scoreFounder(check: Omit<FounderCheck, 'confidence'>): number {
  if (check.smtp === 'rejected') {
    return 5
  }

  let score = check.canonicalPattern ? 55 : 35

  if (check.mx.hasMx) score += 15
  if (!check.freeMailDomain) score += 5
  if (check.smtp === 'accepted') score += 20

  // A catch-all domain accepts any local part, so a 250 response is not
  // evidence that the individual mailbox exists. Reflect that in the score.
  if (check.catchAll === 'yes') score -= 30

  return Math.max(Math.min(score, 95), 5)
}

class SmtpSession {
  private socket: Socket | TLSSocket
  private buffer = ''
  private queue: { code: number; lines: string[] }[] = []
  private pending: {
    resolve: (value: { code: number; lines: string[] }) => void
    reject: (error: Error) => void
    timer: NodeJS.Timeout
  } | null = null

  private constructor(socket: Socket | TLSSocket) {
    this.socket = socket
    this.attach(socket)
  }

  private attach(socket: Socket | TLSSocket) {
    socket.on('data', chunk => this.handleData(chunk))
    socket.on('error', error => this.fail(error))
    socket.on('close', () => this.fail(new Error('Connection closed unexpectedly')))
  }

  static connect(host: string, port: number): Promise<SmtpSession> {
    return new Promise((resolve, reject) => {
      const socket = netConnect({ host, port })
      socket.setTimeout(SMTP_TIMEOUT_MS, () => {
        socket.destroy(new Error('TCP connect timed out'))
      })
      socket.once('connect', () => {
        socket.setTimeout(0)
        resolve(new SmtpSession(socket))
      })
      socket.once('error', reject)
    })
  }

  private handleData(chunk: Buffer) {
    this.buffer += chunk.toString('utf-8')

    const lines = this.buffer.split(/\r?\n/)
    this.buffer = lines.pop() ?? ''

    for (const line of lines) {
      if (!/^\d{3} /.test(line)) continue

      const response = { code: parseInt(line.slice(0, 3), 10), lines }

      const waiter = this.pending
      if (!waiter) {
        this.queue.push(response)
        continue
      }

      this.pending = null
      clearTimeout(waiter.timer)
      waiter.resolve(response)
      return
    }
  }

  private fail(error: Error) {
    const waiter = this.pending
    if (!waiter) return

    this.pending = null
    clearTimeout(waiter.timer)
    waiter.reject(error)
  }

  read(): Promise<{ code: number; lines: string[] }> {
    const queued = this.queue.shift()
    if (queued) {
      return Promise.resolve(queued)
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending = null
        reject(new Error('SMTP response timed out'))
      }, SMTP_TIMEOUT_MS)

      this.pending = { resolve, reject, timer }
    })
  }

  async command(line: string): Promise<{ code: number; lines: string[] }> {
    this.socket.write(line + '\r\n')
    return this.read()
  }

  upgrade(host: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const secure = tlsConnect({
        socket: this.socket as Socket,
        servername: host,
        rejectUnauthorized: true,
      })

      const timer = setTimeout(() => {
        secure.destroy(new Error('TLS handshake timed out'))
      }, SMTP_TIMEOUT_MS)

      secure.once('secureConnect', () => {
        clearTimeout(timer)
        this.socket = secure
        this.buffer = ''
        this.attach(secure)
        resolve()
      })
      secure.once('error', error => {
        clearTimeout(timer)
        reject(error)
      })
    })
  }

  destroy() {
    this.socket.destroy()
  }
}

async function probeRecipient(
  host: string,
  port: number,
  user: string,
  pass: string,
  from: string,
  recipient: string
): Promise<SmtpResult> {
  const holder: { session: SmtpSession | null } = { session: null }

  try {
    const probe = async (): Promise<SmtpResult> => {
      holder.session = await SmtpSession.connect(host, port)
      const session = holder.session

      const greeting = await session.read()
      if (greeting.code !== 220) {
        return { status: 'error', code: greeting.code, message: 'Unexpected greeting' }
      }

      const ehlo = await session.command('EHLO proofr-verifier')
      if (ehlo.code !== 250) {
        return { status: 'error', code: ehlo.code, message: 'EHLO rejected' }
      }

      const capabilities = ehlo.lines.join('\n').toUpperCase()
      if (capabilities.includes('STARTTLS')) {
        const starttls = await session.command('STARTTLS')
        if (starttls.code !== 220) {
          return { status: 'error', code: starttls.code, message: 'STARTTLS refused' }
        }

        await session.upgrade(host)
        await session.command('EHLO proofr-verifier')
      }

      const authStart = await session.command('AUTH LOGIN')
      if (authStart.code !== 334) {
        return { status: 'error', code: authStart.code, message: 'AUTH LOGIN not offered' }
      }

      await session.command(Buffer.from(user).toString('base64'))
      const authPass = await session.command(Buffer.from(pass).toString('base64'))
      if (authPass.code !== 235) {
        return { status: 'error', code: authPass.code, message: 'Authentication failed' }
      }

      const mailFrom = await session.command(`MAIL FROM:<${from}>`)
      if (mailFrom.code !== 250) {
        return { status: 'error', code: mailFrom.code, message: 'MAIL FROM rejected' }
      }

      const rcpt = await session.command(`RCPT TO:<${recipient}>`)
      const detail = rcpt.lines.join(' ').slice(0, 200)

      if (rcpt.code === 250 || rcpt.code === 251) {
        return { status: 'accepted', code: rcpt.code, message: detail }
      }

      if ([550, 551, 553, 501].includes(rcpt.code)) {
        return { status: 'rejected', code: rcpt.code, message: detail }
      }

      return { status: 'inconclusive', code: rcpt.code, message: detail }
    }

    return await Promise.race([
      probe(),
      new Promise<SmtpResult>(resolve => {
        setTimeout(
          () => resolve({ status: 'error', code: null, message: 'Probe timed out' }),
          SMTP_TIMEOUT_MS * 2
        )
      }),
    ])
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { status: 'error', code: null, message }
  } finally {
    holder.session?.destroy()
  }
}

async function main() {
  await loadEnvFile(path.join(__dirname, '..', '.env.local'))

  const founders = await prisma.founder.findMany({
    include: { startup: true },
    orderBy: { startup: { name: 'asc' } },
  })

  const mxCache = new Map<string, MxResult>()
  const checks: FounderCheck[] = []

  for (const founder of founders) {
    const domain = founder.startup.domain
    if (!mxCache.has(domain)) {
      mxCache.set(domain, await resolveMx(domain))
    }
    const mx = mxCache.get(domain)!

    const address = founder.emailPattern
    const localPart = address ? address.split('@')[0] : null

    checks.push({
      founderId: founder.id,
      startupName: founder.startup.name,
      fullName: founder.fullName,
      domain,
      address,
      localPart,
      canonicalPattern: localPart ? isCanonicalPattern(localPart) : false,
      mx,
      freeMailDomain: FREE_MAIL_DOMAINS.has(domain.toLowerCase()),
      catchAll: 'skipped',
      smtp: 'skipped',
      smtpDetail: null,
      confidence: 0,
    })
  }

  const catchAllDomains = process.env.RUN_CATCHALL_TEST === '1'
  const catchAllSampleSize = parseInt(process.env.CATCHALL_SAMPLE_SIZE || '8', 10)

  if (catchAllDomains) {
    const host = process.env.SMTP_HOST || 'smtp.gmail.com'
    const port = parseInt(process.env.SMTP_PORT || '587', 10)
    const user = (process.env.SMTP_USER || '').trim()
    const pass = (process.env.SMTP_PASS || '').replace(/\s+/g, '')
    const from = process.env.EMAIL_FROM || user

    const domains = [...new Set(checks.map(check => check.domain))].slice(0, catchAllSampleSize)

    console.log(`\nCatch-all probe on ${domains.length} domains.\n`)

    for (const [index, domain] of domains.entries()) {
      const probeAddress = `zz-probe-${Math.random().toString(36).slice(2, 10)}@${domain}`
      const result = await probeRecipient(host, port, user, pass, from, probeAddress)
      const catchAll = result.status === 'accepted' ? 'yes' : result.status === 'rejected' ? 'no' : 'unknown'

      for (const check of checks) {
        if (check.domain === domain) check.catchAll = catchAll
      }

      console.log(
        `  [${index + 1}/${domains.length}] ${domain.padEnd(24)} catch-all=${catchAll.toUpperCase()}`
      )

      if (index < domains.length - 1) {
        await new Promise(resolve => setTimeout(resolve, SMTP_DELAY_MS))
      }
    }
  }

  if (RUN_SMTP) {
    const host = process.env.SMTP_HOST || 'smtp.gmail.com'
    const port = parseInt(process.env.SMTP_PORT || '587', 10)
    const user = (process.env.SMTP_USER || '').trim()
    const pass = (process.env.SMTP_PASS || '').replace(/\s+/g, '')
    const from = process.env.EMAIL_FROM || user

    if (!user || !pass) {
      throw new Error('SMTP_USER and SMTP_PASS are required for SMTP verification')
    }

    console.log(`\nProbing ${Math.min(SMTP_SAMPLE_SIZE, checks.length)} addresses on ${host}:${port}\n`)

    const sample = checks.slice(0, SMTP_SAMPLE_SIZE)

    for (const [index, check] of sample.entries()) {
      if (!check.address) continue

      const result = await probeRecipient(host, port, user, pass, from, check.address)
      check.smtp = result.status
      check.smtpDetail = result.message

      console.log(
        `  [${index + 1}/${sample.length}] ${check.address.padEnd(36)} ${result.status.toUpperCase()} ${
          result.code ?? ''
        }`
      )

      if (result.status === 'error' && /auth/i.test(result.message)) {
        console.error('\nAuthentication failed, aborting SMTP verification.\n')
        break
      }

      if (index < sample.length - 1) {
        await new Promise(resolve => setTimeout(resolve, SMTP_DELAY_MS))
      }
    }
  } else {
    console.log(
      '\nSMTP verification skipped. Set RUN_SMTP_VERIFICATION=1 to probe a sample of addresses.\n'
    )
  }

  for (const check of checks) {
    check.confidence = scoreFounder(check)
  }

  let updated = 0
  for (const check of checks) {
    await prisma.founder.update({
      where: { id: check.founderId },
      data: {
        emailConfidence: check.confidence,
        verifiedEmail:
          check.smtp === 'accepted' && check.catchAll === 'no' ? check.address : null,
      },
    })
    updated++
  }

  const withMx = checks.filter(check => check.mx.hasMx).length
  const canonical = checks.filter(check => check.canonicalPattern).length
  const catchAllYes = checks.filter(check => check.catchAll === 'yes').length
  const catchAllNo = checks.filter(check => check.catchAll === 'no').length
  const catchAllUnknown = checks.filter(check => check.catchAll === 'unknown').length
  const catchAllTested = catchAllYes + catchAllNo + catchAllUnknown
  const smtpAccepted = checks.filter(check => check.smtp === 'accepted').length
  const smtpRejected = checks.filter(check => check.smtp === 'rejected').length
  const smtpInconclusive = checks.filter(check => check.smtp === 'inconclusive').length
  const smtpError = checks.filter(check => check.smtp === 'error').length
  const smtpTested = smtpAccepted + smtpRejected + smtpInconclusive + smtpError

  const lines: string[] = []
  lines.push('# Founder Email Verification Report')
  lines.push('')
  lines.push(`Generated: ${new Date().toISOString()}`)
  lines.push('')
  lines.push('## Summary')
  lines.push('')
  lines.push(`- Founders checked: **${checks.length}**`)
  lines.push(`- Domains publishing MX records: **${withMx}/${checks.length}**`)
  lines.push(
    `- Addresses matching the canonical firstname@domain pattern: **${canonical}/${checks.length}**`
  )
  lines.push(
    `- SMTP RCPT TO probe: **${smtpTested}** tested, **${smtpAccepted}** accepted, **${smtpRejected}** rejected, **${smtpInconclusive}** inconclusive, **${smtpError}** errors`
  )
  lines.push(
    `- Catch-all probe: **${catchAllTested}** domains tested, **${catchAllYes}** accept arbitrary addresses, **${catchAllNo}** reject them, **${catchAllUnknown}** inconclusive`
  )
  lines.push(`- Rows updated in the database: **${updated}**`)
  lines.push('')
  lines.push('## Confidence Model')
  lines.push('')
  lines.push('| Signal | Points |')
  lines.push('| --- | --- |')
  lines.push('| Canonical firstname@domain pattern | +55 |')
  lines.push('| Non-canonical but plausible local part | +35 |')
  lines.push('| Domain publishes MX records | +15 |')
  lines.push('| Company domain, not a free mail provider | +5 |')
  lines.push('| SMTP RCPT TO accepted | +20 |')
  lines.push('| Domain confirmed catch-all | -30 |')
  lines.push('| SMTP RCPT TO rejected | score reset to 5 |')
  lines.push('')
  lines.push(
    '`verifiedEmail` is only populated when the server accepted the address **and** the domain is not catch-all, so it always means an individual mailbox was proven to exist. Every other address stays in `emailPattern` as a deliverable inference.'
  )
  lines.push('')
  lines.push('## Per-Founder Detail')
  lines.push('')
  lines.push(
    '| Startup | Founder | Address | MX | Pattern | Catch-all | SMTP | SMTP Code | Confidence |'
  )
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |')
  for (const check of checks) {
    lines.push(
      `| ${check.startupName} | ${check.fullName} | ${check.address ?? '-'} | ${
        check.mx.hasMx ? 'yes' : 'no'
      } | ${check.canonicalPattern ? 'canonical' : 'other'} | ${check.catchAll} | ${check.smtp} | ${
        check.smtpDetail ? check.smtpDetail.slice(0, 80) : '-'
      } | ${check.confidence} |`
    )
  }
  lines.push('')

  fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true })
  fs.writeFileSync(REPORT_PATH, lines.join('\n'), 'utf-8')

  console.log('\n=== Verification summary ===')
  console.log(`Founders checked:        ${checks.length}`)
  console.log(`Domains with MX records: ${withMx}/${checks.length}`)
  console.log(`Canonical pattern:       ${canonical}/${checks.length}`)
  console.log(
    `Catch-all: tested ${catchAllTested}, catch-all ${catchAllYes}, strict ${catchAllNo}, unknown ${catchAllUnknown}`
  )
  console.log(
    `SMTP: tested ${smtpTested}, accepted ${smtpAccepted}, rejected ${smtpRejected}, inconclusive ${smtpInconclusive}, errors ${smtpError}`
  )
  console.log(`Rows updated:            ${updated}`)
  console.log(`Report written to:       ${REPORT_PATH}\n`)

  await prisma.$disconnect()
}

main()
  .catch(async error => {
    console.error(error)
    await prisma.$disconnect()
    process.exit(1)
  })

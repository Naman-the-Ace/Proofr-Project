import { PrismaClient } from '@prisma/client'
import { Socket, connect as netConnect } from 'net'
import { connect as tlsConnect, TLSSocket } from 'tls'
import { promises as dns } from 'dns'
import * as fs from 'fs'
import * as path from 'path'
import {
  AddressEvidence,
  CatchAllState,
  MxLookup,
  ProbeStatus,
  describeMethod,
  interpretMxRecords,
  isProvenMailbox,
  scoreAddressEvidence,
} from '../src/lib/email-verification'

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

// The direct probe talks to the recipient domain's own MX host on port 25.
// It needs no credentials and no relay.
const RUN_MX_PROBE = process.env.RUN_SMTP_VERIFICATION === '1'
const MX_SAMPLE_SIZE = parseInt(process.env.SMTP_SAMPLE_SIZE || '12', 10)
const MX_DELAY_MS = parseInt(process.env.SMTP_DELAY_MS || '5000', 10)
const MX_TIMEOUT_MS = parseInt(process.env.SMTP_TIMEOUT_MS || '20000', 10)
const REPORT_PATH = path.join(__dirname, '..', 'docs', 'email-verification-report.md')

interface MxResult {
  hasMx: boolean
  hosts: string[]
}

interface ProbeResult {
  status: ProbeStatus
  code: number | null
  message: string
}

type FounderCheck = AddressEvidence & {
  founderId: string
  startupName: string
  fullName: string
  domain: string
  address: string | null
  localPart: string | null
  probeDetail: string | null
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
    return interpretMxRecords(records)
  } catch {
    return { hasMx: false, hosts: [] }
  }
}

function isCanonicalPattern(localPart: string): boolean {
  const firstName = localPart.split('.')[0]
  return localPart === firstName || localPart.startsWith(`${firstName}.`)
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
      socket.setTimeout(MX_TIMEOUT_MS, () => {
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
      }, MX_TIMEOUT_MS)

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
      }, MX_TIMEOUT_MS)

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

/**
 * Probe a recipient against the domain's own MX host on port 25.
 *
 * This is deliberately unauthenticated and sends no DATA. It asks the mail
 * server that would actually receive the message whether it would accept the
 * envelope recipient. Probing through a submission relay such as
 * smtp.gmail.com cannot answer that question at all: the relay accepts any
 * recipient it is allowed to relay to and forwards the message on, so its
 * answer describes the relay rather than the recipient.
 */
async function probeMxRecipient(
  host: string,
  recipient: string
): Promise<ProbeResult> {
  const holder: { session: SmtpSession | null } = { session: null }

  try {
    const probe = async (): Promise<ProbeResult> => {
      holder.session = await SmtpSession.connect(host, 25)
      const session = holder.session

      const greeting = await session.read()
      if (greeting.code !== 220) {
        return { status: 'unreachable', code: greeting.code, message: 'Unexpected greeting' }
      }

      const ehlo = await session.command('EHLO proofr.invalid')
      if (ehlo.code !== 250) {
        return { status: 'unreachable', code: ehlo.code, message: 'EHLO rejected' }
      }

      const capabilities = ehlo.lines.join('\n').toUpperCase()
      if (capabilities.includes('STARTTLS')) {
        const starttls = await session.command('STARTTLS')
        if (starttls.code !== 220) {
          return { status: 'unreachable', code: starttls.code, message: 'STARTTLS refused' }
        }

        await session.upgrade(host)
        await session.command('EHLO proofr.invalid')
      }

      const mailFrom = await session.command('MAIL FROM:<probe@proofr.invalid>')
      if (mailFrom.code !== 250) {
        return {
          status: 'unreachable',
          code: mailFrom.code,
          message: `MAIL FROM rejected: ${mailFrom.lines.join(' ').slice(0, 120)}`,
        }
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
      new Promise<ProbeResult>(resolve => {
        setTimeout(
          () => resolve({ status: 'unreachable', code: null, message: 'Probe timed out' }),
          MX_TIMEOUT_MS * 2
        )
      }),
    ])
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { status: 'unreachable', code: null, message }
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
  const checkedAt = new Date()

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
      probe: 'skipped',
      probeDetail: null,
      probeHost: null,
      confidence: 0,
    })
  }

  if (RUN_MX_PROBE) {
    const sample = checks.filter(check => check.mx.hasMx && check.address).slice(0, MX_SAMPLE_SIZE)

    console.log(
      `\nDirect MX probe on port 25 for ${sample.length} domains (no relay, no DATA sent).\n`
    )

    for (const [index, check] of sample.entries()) {
      const host = check.mx.hosts[0]
      check.probeHost = host

      const result = await probeMxRecipient(host, check.address!)
      check.probe = result.status
      check.probeDetail = result.message

      // The catch-all test has to run against the same host, because that is
      // the server whose behaviour decides whether a 250 means anything.
      if (result.status === 'accepted') {
        const randomAddress = `zz-probe-${Math.random().toString(36).slice(2, 10)}@${check.domain}`
        const randomResult = await probeMxRecipient(host, randomAddress)
        check.catchAll =
          randomResult.status === 'accepted'
            ? 'yes'
            : randomResult.status === 'rejected'
              ? 'no'
              : 'unknown'
      } else if (result.status === 'rejected') {
        // A rejected random address would be the control, but a rejected
        // real address already proves the domain is strict.
        check.catchAll = 'no'
      }

      console.log(
        `  [${index + 1}/${sample.length}] ${check.address!.padEnd(36)} ${result.status.toUpperCase()} ${
          result.code ?? ''
        } catch-all=${check.catchAll}`
      )

      if (index < sample.length - 1) {
        await new Promise(resolve => setTimeout(resolve, MX_DELAY_MS))
      }
    }
  } else {
    console.log(
      '\nDirect MX probe skipped. Set RUN_SMTP_VERIFICATION=1 to probe a sample of domains on port 25.\n'
    )
  }

  for (const check of checks) {
    check.confidence = scoreAddressEvidence(check)
  }

  let updated = 0
  for (const check of checks) {
    // A mailbox is only marked verified when the domain's own MX host
    // accepted the address AND rejected a random local part at the same
    // host. Anything else leaves verifiedEmail empty.
    const proven = isProvenMailbox(check)
    const method = describeMethod(check)

    await prisma.founder.update({
      where: { id: check.founderId },
      data: {
        emailConfidence: check.confidence,
        emailDeliverable: check.mx.hasMx,
        emailMethod: method,
        verifiedEmail: proven ? check.address : null,
        lastChecked: checkedAt,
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
  const probeAccepted = checks.filter(check => check.probe === 'accepted').length
  const probeRejected = checks.filter(check => check.probe === 'rejected').length
  const probeInconclusive = checks.filter(check => check.probe === 'inconclusive').length
  const probeUnreachable = checks.filter(check => check.probe === 'unreachable').length
  const probeTested =
    probeAccepted + probeRejected + probeInconclusive + probeUnreachable
  const proven = checks.filter(
    check => check.probe === 'accepted' && check.catchAll === 'no'
  ).length

  const lines: string[] = []
  lines.push('# Founder Email Verification Report')
  lines.push('')
  lines.push(`Generated: ${checkedAt.toISOString()}`)
  lines.push('')
  lines.push('## What this report does and does not prove')
  lines.push('')
  lines.push(
    'Every address in this database is **inferred from a pattern**, not read from a published contact page. The strongest general claim this report supports is domain-level MX evidence. An MX record does not prove that the inferred mailbox exists or that a message will be delivered.'
  )
  lines.push('')
  lines.push(
    'An individual mailbox existing is a stronger claim, and it is only recorded in `verifiedEmail` when the domain\'s **own MX host on port 25** accepted the address **and** rejected a deliberately random local part at that same host. A relay such as `smtp.gmail.com` cannot answer this question: it accepts any recipient it may relay to, so its answer describes the relay, not the recipient. This report therefore never treats a relay response as evidence.'
  )
  lines.push('')
  lines.push('## Summary')
  lines.push('')
  lines.push(`- Founders checked: **${checks.length}**`)
  lines.push(`- Domains publishing MX records (domain-level evidence only): **${withMx}/${checks.length}**`)
  lines.push(
    `- Addresses matching the canonical firstname@domain pattern: **${canonical}/${checks.length}**`
  )
  lines.push(
    `- Direct MX probe on port 25: **${probeTested}** tested, **${probeAccepted}** accepted, **${probeRejected}** rejected, **${probeInconclusive}** inconclusive, **${probeUnreachable}** unreachable`
  )
  lines.push(
    `- Catch-all probe at the same MX host: **${catchAllTested}** domains tested, **${catchAllYes}** accept arbitrary addresses, **${catchAllNo}** reject them, **${catchAllUnknown}** inconclusive`
  )
  lines.push(`- Individual mailboxes proven to exist: **${proven}**`)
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
  lines.push('| Direct MX probe (port 25) accepted the address | +20 |')
  lines.push('| Direct MX probe confirmed the host is catch-all | -30 |')
  lines.push('| Direct MX probe rejected the address | score reset to 5 |')
  lines.push('')
  lines.push(
    '`verifiedEmail` is populated only when the direct probe accepted the address **and** the same host rejected a random local part. `emailDeliverable` records that the domain publishes MX records. `emailMethod` records which checks were actually run for that row.'
  )
  lines.push('')
  lines.push('## Per-Founder Detail')
  lines.push('')
  lines.push(
    '| Startup | Founder | Address | MX | Pattern | Direct probe | Catch-all | Probe code | Confidence |'
  )
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |')
  for (const check of checks) {
    lines.push(
      `| ${check.startupName} | ${check.fullName} | ${check.address ?? '-'} | ${
        check.mx.hasMx ? 'yes' : 'no'
      } | ${check.canonicalPattern ? 'canonical' : 'other'} | ${check.probe} | ${
        check.catchAll
      } | ${check.probeDetail ? check.probeDetail.slice(0, 80) : '-'} | ${check.confidence} |`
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
    `Direct MX probe: tested ${probeTested}, accepted ${probeAccepted}, rejected ${probeRejected}, inconclusive ${probeInconclusive}, unreachable ${probeUnreachable}`
  )
  console.log(`Mailboxes proven:        ${proven}`)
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

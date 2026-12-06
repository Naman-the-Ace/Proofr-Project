import { prisma } from '@/lib/prisma'
import { verifyEmailConfig } from '@/lib/email'

export const dynamic = 'force-dynamic'

export async function GET() {
  const startedAt = Date.now()

  let database: 'up' | 'down' = 'up'

  try {
    await prisma.$queryRaw`SELECT 1`
  } catch {
    database = 'down'
  }

  const smtpConfigured = Boolean(process.env.SMTP_USER && process.env.SMTP_PASS)
  let smtp: 'ok' | 'auth_failed' | 'not_configured' = smtpConfigured
    ? 'auth_failed'
    : 'not_configured'

  if (smtpConfigured) {
    smtp = (await verifyEmailConfig()) ? 'ok' : 'auth_failed'
  }

  const healthy = database === 'up'

  return Response.json(
    {
      status: healthy ? 'ok' : 'degraded',
      database,
      smtp,
      latencyMs: Date.now() - startedAt,
    },
    { status: healthy ? 200 : 503 }
  )
}

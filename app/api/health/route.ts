import { prisma } from '@/lib/prisma'
import { verifyEmailConfig, getEmailTransport } from '@/lib/email'

export const dynamic = 'force-dynamic'

export async function GET() {
  const startedAt = Date.now()

  let database: 'up' | 'down' = 'up'

  try {
    await prisma.$queryRaw`SELECT 1`
  } catch {
    database = 'down'
  }

  const transport = getEmailTransport()
  const smtpConfigured =
    transport === 'resend'
      ? Boolean(process.env.RESEND_API_KEY)
      : Boolean(process.env.SMTP_USER && process.env.SMTP_PASS)

  let email: 'ok' | 'auth_failed' | 'not_configured' = smtpConfigured
    ? 'auth_failed'
    : 'not_configured'

  if (smtpConfigured) {
    const result = await verifyEmailConfig()
    email = result.ok ? 'ok' : 'auth_failed'
  }

  const healthy = database === 'up'

  return Response.json(
    {
      status: healthy ? 'ok' : 'degraded',
      database,
      email,
      transport,
      latencyMs: Date.now() - startedAt,
    },
    { status: healthy ? 200 : 503 }
  )
}

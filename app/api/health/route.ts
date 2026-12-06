import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export async function GET() {
  const startedAt = Date.now()

  try {
    await prisma.$queryRaw`SELECT 1`

    return Response.json({
      status: 'ok',
      database: 'up',
      latencyMs: Date.now() - startedAt,
    })
  } catch {
    return Response.json(
      {
        status: 'degraded',
        database: 'down',
        latencyMs: Date.now() - startedAt,
      },
      { status: 503 }
    )
  }
}

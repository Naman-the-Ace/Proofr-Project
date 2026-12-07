import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { jsonSafe } from '@/lib/json'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return Response.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const emails = await prisma.outreachEmail.findMany({
      where: { userId: session.user.id },
      include: {
        founder: {
          include: {
            startup: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    const matches = await prisma.match.findMany({
      where: { userId: session.user.id },
      select: { founderId: true, reasons: true },
    })
    const reasonsByFounder = new Map(matches.map(m => [m.founderId, m.reasons]))

    // The Resend sandbox domain can only deliver to the account owner, so a
    // real founder send is only possible once a custom domain is verified.
    const resendFrom = process.env.RESEND_FROM?.trim() || ''
    const canSendToFounder = Boolean(resendFrom) && !resendFrom.includes('@resend.dev')

    return Response.json(jsonSafe({
      canSendToFounder,
      emails: emails.map(email => ({
        ...email,
        matchReasons: reasonsByFounder.get(email.founderId) ?? [],
      })),
    }))
  } catch (error) {
    console.error('Emails fetch error:', error)
    return Response.json({ message: 'Failed to load emails' }, { status: 500 })
  }
}

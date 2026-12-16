import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { jsonSafe } from '@/lib/json'
import { canSendToFounder, isDemoAccountEmail } from '@/lib/email'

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

    // Keep the button behind the same opt-in and transport checks as the send
    // endpoint. Demo accounts and unverified recipients never get a send button.
    const founderSendingAvailable = canSendToFounder()
      && Boolean(session.user.email)
      && !isDemoAccountEmail(session.user.email || '')

    return Response.json(jsonSafe({
      canSendToFounder: founderSendingAvailable,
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

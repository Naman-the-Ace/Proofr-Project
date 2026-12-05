import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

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

    return Response.json({ emails })
  } catch (error) {
    console.error('Emails fetch error:', error)
    return Response.json({ message: 'Failed to load emails' }, { status: 500 })
  }
}
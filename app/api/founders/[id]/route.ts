import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { jsonSafe } from '@/lib/json'

export const dynamic = 'force-dynamic'

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return Response.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const founder = await prisma.founder.findUnique({
      where: { id: params.id },
      include: {
        startup: true,
      },
    })

    if (!founder) {
      return Response.json({ message: 'Founder not found' }, { status: 404 })
    }

    // Get match reasons for this user
    const match = await prisma.match.findUnique({
      where: {
        userId_founderId: {
          userId: session.user.id,
          founderId: params.id,
        },
      },
    })

    return Response.json(jsonSafe({
      founder: {
        ...founder,
        matchReasons: match?.reasons || [],
      },
    }))
  } catch (error) {
    console.error('Founder fetch error:', error)
    return Response.json({ message: 'Failed to load founder' }, { status: 500 })
  }
}

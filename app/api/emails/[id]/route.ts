import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return Response.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const { subject, body, status } = await request.json()

    const email = await prisma.outreachEmail.findUnique({
      where: { id: params.id },
    })

    if (!email || email.userId !== session.user.id) {
      return Response.json({ message: 'Email not found' }, { status: 404 })
    }

    const updated = await prisma.outreachEmail.update({
      where: { id: params.id },
      data: {
        subject: subject ?? undefined,
        body: body ?? undefined,
        status: status ?? undefined,
      },
    })

    return Response.json({ email: updated })
  } catch (error) {
    console.error('Email update error:', error)
    return Response.json({ message: 'Failed to update email' }, { status: 500 })
  }
}

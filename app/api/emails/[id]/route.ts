import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { emailUpdateSchema, parseBody } from '@/lib/validation'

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

    const parsed = parseBody(emailUpdateSchema, await request.json())
    if (!parsed.ok) {
      return Response.json({ message: parsed.message }, { status: 400 })
    }

    const { subject, body, status } = parsed.data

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

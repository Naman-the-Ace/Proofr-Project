import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { sendTestEmail } from '@/lib/email'
import { composeFounderBodies } from '@/lib/outreach-body'
import { sendToFounderSchema, parseBody } from '@/lib/validation'

export const dynamic = 'force-dynamic'

function sendingDomainIsReady(): boolean {
  const from = process.env.RESEND_FROM?.trim() || ''
  // Resend's onboarding@resend.dev sandbox can only deliver to the account
  // owner's own address, so a real founder send needs a verified domain.
  return Boolean(from) && !from.includes('@resend.dev')
}

export async function POST(request: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id || !session?.user?.email) {
      return Response.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const parsed = parseBody(sendToFounderSchema, await request.json())
    if (!parsed.ok) {
      return Response.json({ message: parsed.message }, { status: 400 })
    }

    const { founderId, subject, body } = parsed.data

    if (!sendingDomainIsReady()) {
      return Response.json(
        {
          message:
            'Real founder sends need a verified sending domain. RESEND_FROM is still the Resend sandbox, which can only deliver to your own address. Use "Send Test" for now.',
          code: 'SENDING_DOMAIN_NOT_VERIFIED',
        },
        { status: 503 }
      )
    }

    const founder = await prisma.founder.findUnique({
      where: { id: founderId },
      include: { startup: true },
    })

    if (!founder) {
      return Response.json({ message: 'Founder not found' }, { status: 404 })
    }

    const recipient = founder.verifiedEmail || founder.emailPattern
    if (!recipient) {
      return Response.json(
        { message: `No email address is known for ${founder.fullName}.` },
        { status: 422 }
      )
    }

    const existingEmail = await prisma.outreachEmail.findFirst({
      where: { userId: session.user.id, founderId },
    })

    const outreachEmail = existingEmail
      ? await prisma.outreachEmail.update({
          where: { id: existingEmail.id },
          data: { subject, body, isTest: false },
        })
      : await prisma.outreachEmail.create({
          data: {
            userId: session.user.id,
            founderId,
            subject,
            body,
            status: 'DRAFT',
            isTest: false,
          },
        })

    const isNewRecord = !existingEmail

    // A founder gets exactly what the candidate wrote. No product footer, no
    // tracking pixel, and no match reasons - the reasons describe the
    // candidate's own education, employers and location, so including them
    // would hand a stranger a summary of the candidate's private profile.
    const founderBodies = composeFounderBodies(body)

    const result = await sendTestEmail(
      recipient,
      subject,
      founderBodies.text,
      founderBodies.html
    )

    if (!result.success) {
      if (isNewRecord) {
        await prisma.outreachEmail.update({
          where: { id: outreachEmail.id },
          data: { status: 'DRAFT', sentAt: null },
        })
      }
      return Response.json({ message: 'Failed to send email', error: result.error }, { status: 500 })
    }

    const sent = await prisma.outreachEmail.update({
      where: { id: outreachEmail.id },
      data: {
        status: 'SENT',
        sentAt: new Date(),
        isTest: false,
      },
    })

    return Response.json({
      success: true,
      messageId: result.messageId,
      outreachEmailId: sent.id,
      recipient,
      trackingEnabled: false,
    })
  } catch (error) {
    console.error('Send email error:', error)
    return Response.json({ message: 'Failed to send email' }, { status: 500 })
  }
}

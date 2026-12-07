import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { sendTestEmail } from '@/lib/email'
import { addTrackingToEmailBody, addTrackingToEmailHtml } from '@/lib/tracking'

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

    const { founderId, subject, body, confirm } = await request.json()

    if (!founderId || !subject || !body) {
      return Response.json({ message: 'Missing required fields' }, { status: 400 })
    }

    if (confirm !== true) {
      return Response.json(
        { message: 'Sending to a founder requires an explicit confirmation.' },
        { status: 400 }
      )
    }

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

    const match = await prisma.match.findUnique({
      where: {
        userId_founderId: {
          userId: session.user.id,
          founderId,
        },
      },
    })
    const matchReasonsText = match?.reasons.join(', ') || 'N/A'

    const trackedTextBody = addTrackingToEmailBody(
      `${body}\n\n---\nSent via Proofr Cold Email Tool\nFounder: ${founder.fullName} (${founder.role} at ${founder.startup.name})\nMatch reasons: ${matchReasonsText}`,
      outreachEmail.id
    )

    const trackedHtmlBody = addTrackingToEmailHtml(
      `<html><body>${body.replace(/\n/g, '<br>')}<br><br>---<br>Sent via Proofr Cold Email Tool<br>Founder: ${founder.fullName} (${founder.role} at ${founder.startup.name})<br>Match reasons: ${matchReasonsText}</body></html>`,
      outreachEmail.id
    )

    const result = await sendTestEmail(recipient, subject, trackedTextBody, trackedHtmlBody)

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
      trackingEnabled: true,
    })
  } catch (error) {
    console.error('Send email error:', error)
    return Response.json({ message: 'Failed to send email' }, { status: 500 })
  }
}

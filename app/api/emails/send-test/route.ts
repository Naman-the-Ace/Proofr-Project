import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { sendTestEmail, resolveTestRecipient } from '@/lib/email'
import { addTrackingToEmailBody, addTrackingToEmailHtml } from '@/lib/tracking'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id || !session?.user?.email) {
      return Response.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const { founderId, subject, body } = await request.json()

    if (!founderId || !subject || !body) {
      return Response.json({ message: 'Missing required fields' }, { status: 400 })
    }

    // Get founder and user profile
    const founder = await prisma.founder.findUnique({
      where: { id: founderId },
      include: { startup: true },
    })

    if (!founder) {
      return Response.json({ message: 'Founder not found' }, { status: 404 })
    }

    // Create or update outreach email record
    const existingEmail = await prisma.outreachEmail.findFirst({
      where: { userId: session.user.id, founderId },
    })

    const outreachEmail = existingEmail
      ? await prisma.outreachEmail.update({
          where: { id: existingEmail.id },
          data: {
            subject,
            body,
            status: 'SENT',
            sentAt: new Date(),
          },
        })
      : await prisma.outreachEmail.create({
          data: {
            userId: session.user.id,
            founderId,
            subject,
            body,
            status: 'SENT',
            sentAt: new Date(),
          },
        })

    // Match reasons live on the Match record, not on the Founder
    const match = await prisma.match.findUnique({
      where: {
        userId_founderId: {
          userId: session.user.id,
          founderId,
        },
      },
    })
    const matchReasonsText = match?.reasons.join(', ') || 'N/A'

    // Add tracking pixel to email body
    const trackedTextBody = addTrackingToEmailBody(
      `${body}\n\n---\nSent via Proofr Cold Email Tool\nFounder: ${founder.fullName} (${founder.role} at ${founder.startup.name})\nMatch reasons: ${matchReasonsText}`,
      outreachEmail.id
    )

    const trackedHtmlBody = addTrackingToEmailHtml(
      `${body.replace(/\n/g, '<br>')}<br><br>---<br>Sent via Proofr Cold Email Tool<br>Founder: ${founder.fullName} (${founder.role} at ${founder.startup.name})<br>Match reasons: ${matchReasonsText}`,
      outreachEmail.id
    )

    const result = await sendTestEmail(
      resolveTestRecipient(session.user.email),
      subject,
      trackedTextBody,
      trackedHtmlBody
    )

    if (!result.success) {
      return Response.json({ message: 'Failed to send email', error: result.error }, { status: 500 })
    }

    return Response.json({
      success: true,
      messageId: result.messageId,
      outreachEmailId: outreachEmail.id,
      trackingEnabled: true,
    })
  } catch (error) {
    console.error('Send test email error:', error)
    return Response.json({ message: 'Failed to send test email' }, { status: 500 })
  }
}

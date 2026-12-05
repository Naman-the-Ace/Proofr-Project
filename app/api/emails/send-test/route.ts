import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { sendTestEmail } from '@/lib/email'
import { addTrackingToEmailBody, addTrackingToEmailHtml } from '@/lib/tracking'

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
    const [founder, userProfile] = await Promise.all([
      prisma.founder.findUnique({
        where: { id: founderId },
        include: { startup: true },
      }),
      prisma.userProfile.findUnique({
        where: { userId: session.user.id },
      }),
    ])

    if (!founder) {
      return Response.json({ message: 'Founder not found' }, { status: 404 })
    }

    // Create or update outreach email record
    const outreachEmail = await prisma.outreachEmail.upsert({
      where: {
        userId_founderId: {
          userId: session.user.id,
          founderId,
        },
      },
      update: {
        subject,
        body,
        status: 'SENT',
        sentAt: new Date(),
      },
      create: {
        userId: session.user.id,
        founderId,
        subject,
        body,
        status: 'SENT',
        sentAt: new Date(),
      },
    })

    // Add tracking pixel to email body
    const trackedTextBody = addTrackingToEmailBody(
      `${body}\n\n---\nSent via Proofr Cold Email Tool\nFounder: ${founder.fullName} (${founder.role} at ${founder.startup.name})\nMatch reasons: ${founder.matchReasons?.join(', ') || 'N/A'}`,
      outreachEmail.id
    )

    const trackedHtmlBody = addTrackingToEmailHtml(
      `${body.replace(/\n/g, '<br>')}<br><br>---<br>Sent via Proofr Cold Email Tool<br>Founder: ${founder.fullName} (${founder.role} at ${founder.startup.name})<br>Match reasons: ${founder.matchReasons?.join(', ') || 'N/A'}`,
      outreachEmail.id
    )

    const result = await sendTestEmail(
      session.user.email,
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
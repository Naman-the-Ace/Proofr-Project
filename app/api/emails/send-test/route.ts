import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { sendTestEmail, resolveTestRecipient, isDemoAccountEmail } from '@/lib/email'
import { composeTestBodies } from '@/lib/outreach-body'
import { generateTrackingPixelHtml } from '@/lib/tracking'
import { emailContentSchema, parseBody } from '@/lib/validation'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id || !session?.user?.email) {
      return Response.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const parsed = parseBody(emailContentSchema, await request.json())
    if (!parsed.ok) {
      return Response.json({ message: parsed.message }, { status: 400 })
    }

    const { founderId, subject, body } = parsed.data

    const founder = await prisma.founder.findUnique({
      where: { id: founderId },
      include: { startup: true },
    })

    if (!founder) {
      return Response.json({ message: 'Founder not found' }, { status: 404 })
    }

    const recipient = resolveTestRecipient(session.user.email)
    if (isDemoAccountEmail(recipient)) {
      return Response.json(
        {
          message: 'Set TEST_RECIPIENT_EMAIL to a real inbox before using a demo test send.',
          code: 'TEST_RECIPIENT_NOT_CONFIGURED',
        },
        { status: 503 }
      )
    }

    // Create or update the outreach email record. The status is only moved to
    // SENT once the provider actually accepts the message.
    const existingEmail = await prisma.outreachEmail.findFirst({
      where: { userId: session.user.id, founderId },
    })

    const outreachEmail = existingEmail
      ? await prisma.outreachEmail.update({
          where: { id: existingEmail.id },
          data: {
            subject,
            body,
            status: 'DRAFT',
            sentAt: null,
            isTest: true,
          },
        })
      : await prisma.outreachEmail.create({
          data: {
            userId: session.user.id,
            founderId,
            subject,
            body,
            status: 'DRAFT',
            isTest: true,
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

    // A test send goes back to the candidate, so it keeps the product footer
    // and the tracking pixel. That is the whole point of a test send: the
    // candidate sees exactly what the instrumented email looks like.
    const testBodies = composeTestBodies(
      body,
      {
        fullName: founder.fullName,
        role: founder.role,
        startupName: founder.startup.name,
      },
      matchReasonsText,
      generateTrackingPixelHtml(outreachEmail.id)
    )

    const result = await sendTestEmail(
      recipient,
      subject,
      testBodies.text,
      testBodies.html
    )

    if (!result.success) {
      // The send failed, so a freshly created record must not claim to be sent.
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
        isTest: true,
      },
    })

    return Response.json({
      success: true,
      messageId: result.messageId,
      outreachEmailId: sent.id,
      trackingEnabled: true,
    })
  } catch (error) {
    console.error('Send test email error:', error)
    return Response.json({ message: 'Failed to send test email' }, { status: 500 })
  }
}

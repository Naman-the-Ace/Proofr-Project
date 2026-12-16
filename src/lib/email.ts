import nodemailer from 'nodemailer'

export type EmailTransport = 'resend' | 'smtp'

export interface SendResult {
  success: boolean
  messageId?: string
  error?: string
}

const smtpUser = process.env.SMTP_USER?.trim()
const smtpPass = process.env.SMTP_PASS?.replace(/\s+/g, '')
const resendApiKey = process.env.RESEND_API_KEY?.trim()
const resendFrom = process.env.RESEND_FROM?.trim() || 'Proofr <onboarding@resend.dev>'

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: false,
  auth: smtpUser && smtpPass ? { user: smtpUser, pass: smtpPass } : undefined,
})

export function getEmailTransport(): EmailTransport {
  return resendApiKey ? 'resend' : 'smtp'
}

export function isDemoAccountEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith('@proofr.local')
}

export function isRealFounderSendingEnabled(): boolean {
  return process.env.ENABLE_REAL_FOUNDER_SENDING?.trim().toLowerCase() === 'true'
}

export function hasCustomResendSender(): boolean {
  // The dashboard still has to verify the domain; this check only establishes
  // that founder sending would use Resend with a non-sandbox sender.
  return getEmailTransport() === 'resend' && !resendFrom.toLowerCase().includes('@resend.dev')
}

export function canSendToFounder(): boolean {
  return isRealFounderSendingEnabled() && hasCustomResendSender()
}

export function resolveTestRecipient(sessionEmail: string): string {
  const override = process.env.TEST_RECIPIENT_EMAIL?.trim()
  if (!override) return sessionEmail

  const usingResendSandbox = getEmailTransport() === 'resend' && resendFrom.toLowerCase().includes('@resend.dev')
  // Demo accounts use a reserved, non-deliverable domain. They always need an
  // explicitly configured real inbox, regardless of the sending transport.
  return usingResendSandbox || isDemoAccountEmail(sessionEmail) ? override : sessionEmail
}

function toHtmlBody(textBody: string): string {
  return textBody
    .split('\n')
    .map(line => `<p>${line}</p>`)
    .join('')
}

async function sendViaResend(
  to: string,
  subject: string,
  textBody: string,
  htmlBody: string
): Promise<SendResult> {
  const from = resendFrom

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        text: textBody,
        html: htmlBody,
      }),
    })

    const payload = (await response.json()) as { id?: string; message?: string }

    if (!response.ok) {
      const message = payload.message || `Resend responded with ${response.status}`
      console.error('Resend send error:', message)
      return { success: false, error: message }
    }

    return { success: true, messageId: payload.id }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown email error'
    console.error('Resend send error:', message)
    return { success: false, error: message }
  }
}

async function sendViaSmtp(
  to: string,
  subject: string,
  textBody: string,
  htmlBody: string,
  resumeBuffer?: Buffer
): Promise<SendResult> {
  try {
    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM || smtpUser,
      to,
      subject,
      text: textBody,
      html: htmlBody,
      attachments: resumeBuffer
        ? [
            {
              filename: 'resume.pdf',
              content: resumeBuffer,
              contentType: 'application/pdf',
            },
          ]
        : [],
    })

    return { success: true, messageId: info.messageId }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown email error'
    console.error('Email send error:', message)
    return { success: false, error: message }
  }
}

export async function sendTestEmail(
  to: string,
  subject: string,
  textBody: string,
  htmlBody?: string,
  resumeBuffer?: Buffer
): Promise<SendResult> {
  const generatedHtmlBody = htmlBody || toHtmlBody(textBody)

  if (getEmailTransport() === 'resend') {
    return sendViaResend(to, subject, textBody, generatedHtmlBody)
  }

  return sendViaSmtp(to, subject, textBody, generatedHtmlBody, resumeBuffer)
}

export async function verifyEmailConfig(): Promise<{ ok: boolean; error: string | null }> {
  if (getEmailTransport() === 'resend') {
    try {
      const response = await fetch('https://api.resend.com/domains', {
        headers: { Authorization: `Bearer ${resendApiKey}` },
      })

      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as {
          message?: string
          name?: string
        }

        if (payload.name === 'restricted_api_key') {
          return { ok: true, error: null }
        }

        const message = payload.message || `Resend responded with ${response.status}`
        console.error('Resend verification failed:', message)
        return { ok: false, error: message }
      }

      return { ok: true, error: null }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      console.error('Resend verification failed:', message)
      return { ok: false, error: message }
    }
  }

  try {
    await transporter.verify()
    return { ok: true, error: null }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error('SMTP verification failed:', message)
    return { ok: false, error: message }
  }
}

export default transporter

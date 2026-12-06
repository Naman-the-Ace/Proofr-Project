import nodemailer from 'nodemailer'

const smtpUser = process.env.SMTP_USER?.trim()
const smtpPass = process.env.SMTP_PASS?.replace(/\s+/g, '')

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: false,
  auth: smtpUser && smtpPass ? { user: smtpUser, pass: smtpPass } : undefined,
})

export async function sendTestEmail(
  to: string,
  subject: string,
  textBody: string,
  htmlBody?: string,
  resumeBuffer?: Buffer
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const generatedHtmlBody = htmlBody || textBody
      .split('\n')
      .map(line => `<p>${line}</p>`)
      .join('')

    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM || process.env.SMTP_USER,
      to,
      subject,
      text: textBody,
      html: generatedHtmlBody,
      attachments: resumeBuffer ? [{
        filename: 'resume.pdf',
        content: resumeBuffer,
        contentType: 'application/pdf',
      }] : [],
    })

    return { success: true, messageId: info.messageId }
  } catch (error) {
    console.error('Email send error:', error)
    return { success: false, error: error instanceof Error ? error.message : 'Unknown email error' }
  }
}

export async function verifyEmailConfig(): Promise<boolean> {
  try {
    await transporter.verify()
    return true
  } catch {
    return false
  }
}

export default transporter
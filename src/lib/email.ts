import nodemailer from 'nodemailer'

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
})

export async function sendTestEmail(
  to: string,
  subject: string,
  body: string,
  resumeBuffer?: Buffer
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const htmlBody = body
      .split('\n')
      .map(line => `<p>${line}</p>`)
      .join('')

    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM || process.env.SMTP_USER,
      to,
      subject,
      text: body,
      html: htmlBody,
      attachments: resumeBuffer ? [{
        filename: 'resume.pdf',
        content: resumeBuffer,
        contentType: 'application/pdf',
      }] : [],
    })

    return { success: true, messageId: info.messageId }
  } catch (error: any) {
    console.error('Email send error:', error)
    return { success: false, error: error.message }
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
import { prisma } from '@/lib/prisma'

export function generateTrackingPixelUrl(emailId: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
  return `${baseUrl}/api/track/open/${emailId}`
}

export function generateTrackingPixelHtml(emailId: string): string {
  const url = generateTrackingPixelUrl(emailId)
  return `<img src="${url}" alt="" width="1" height="1" style="display:none;" />`
}

export async function recordEmailOpen(emailId: string, metadata?: {
  ip?: string
  userAgent?: string
  location?: string
}): Promise<void> {
  try {
    await prisma.outreachEmail.update({
      where: { id: emailId },
      data: {
        status: 'OPENED',
        openedAt: new Date(),
      },
    })
  } catch (error) {
    console.error('Failed to record email open:', error)
  }
}

export function addTrackingToEmailBody(body: string, emailId: string): string {
  const trackingPixel = generateTrackingPixelHtml(emailId)
  return `${body}\n\n${trackingPixel}`
}

export function addTrackingToEmailHtml(htmlBody: string, emailId: string): string {
  const trackingPixel = generateTrackingPixelHtml(emailId)
  return htmlBody.replace('</body>', `${trackingPixel}</body>`)
}
import { prisma } from '@/lib/prisma'

export function resolveTrackingBaseUrl(
  appUrl: string | undefined,
  nodeEnv: string | undefined
): string {
  const baseUrl = appUrl?.trim()
  if (!baseUrl) {
    throw new Error('NEXT_PUBLIC_APP_URL is not set; tracking pixels would point at the wrong host')
  }
  if (nodeEnv === 'production' && baseUrl.startsWith('http://localhost')) {
    throw new Error('NEXT_PUBLIC_APP_URL must be the public https URL in production')
  }
  return baseUrl
}

export function generateTrackingPixelUrl(emailId: string): string {
  const baseUrl = resolveTrackingBaseUrl(
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.NODE_ENV
  )
  return `${baseUrl}/api/track/open/${emailId}`
}

export function generateTrackingPixelHtml(emailId: string): string {
  const url = generateTrackingPixelUrl(emailId)
  return `<img src="${url}" alt="" width="1" height="1" style="display:none;" />`
}

export async function recordEmailOpen(emailId: string): Promise<void> {
  try {
    const current = await prisma.outreachEmail.findUnique({
      where: { id: emailId },
      select: { status: true, openedAt: true },
    })

    if (!current) return

    // A tracking pixel hit records an open, but it is not proof a human read
    // the email (image blocking and privacy proxies affect it). Never downgrade
    // a higher-intent state that the candidate set manually, and record the
    // first open time only once.
    if (current.status === 'REPLIED' || current.status === 'MEETING_BOOKED') {
      return
    }

    await prisma.outreachEmail.update({
      where: { id: emailId },
      data: {
        status: 'OPENED',
        // openedAt is written once, on the first open.
        ...(current.openedAt === null ? { openedAt: new Date() } : {}),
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

  if (htmlBody.includes('</body>')) {
    return htmlBody.replace('</body>', `${trackingPixel}</body>`)
  }

  // The HTML we build has no closing body tag, so append the pixel rather
  // than silently dropping it.
  return `${htmlBody}${trackingPixel}`
}
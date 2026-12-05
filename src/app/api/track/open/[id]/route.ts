import { prisma } from '@/lib/prisma'
import { recordEmailOpen } from '@/lib/tracking'

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const emailId = params.id

  // Record the open
  await recordEmailOpen(emailId, {
    userAgent: request.headers.get('user-agent') || undefined,
  })

  // Return 1x1 transparent GIF
  const gifBuffer = Buffer.from(
    'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
    'base64'
  )

  return new Response(gifBuffer, {
    headers: {
      'Content-Type': 'image/gif',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0',
    },
  })
}
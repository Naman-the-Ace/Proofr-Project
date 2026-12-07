import { randomBytes } from 'crypto'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

const DEMO_EMAIL = 'demo@proofr.local'
const DEMO_NAME = 'Demo User'

function demoModeEnabled(): boolean {
  return process.env.DEMO_MODE?.trim().toLowerCase() === 'true'
}

export async function POST(request: Request) {
  // Demo access is opt-in and off unless it is explicitly switched on.
  if (!demoModeEnabled()) {
    return Response.json({ message: 'Not found' }, { status: 404 })
  }

  try {
    const existing = await prisma.user.findUnique({
      where: { email: DEMO_EMAIL },
    })

    const user = existing
      ? await prisma.user.update({
          where: { id: existing.id },
          data: { name: DEMO_NAME },
        })
      : await prisma.user.create({
          data: {
            email: DEMO_EMAIL,
            name: DEMO_NAME,
          },
        })

    // Give the demo account a profile that actually matches founders, so the
    // reviewer lands on a populated product rather than an empty state.
    await prisma.userProfile.upsert({
      where: { userId: user.id },
      update: {
        name: DEMO_NAME,
        education: ['IIT Bombay'],
        companies: ['Flipkart'],
        skills: ['Payments', 'FinTech', 'SaaS', 'E-commerce'],
        interests: ['Fintech', 'Startups', 'Consumer'],
        hometown: 'Bengaluru, Karnataka',
        highSchool: 'BITS Pilani',
        activities: ['Chess', 'Debate'],
        preferredSectors: ['Fintech', 'SaaS'],
      },
      create: {
        userId: user.id,
        email: DEMO_EMAIL,
        name: DEMO_NAME,
        education: ['IIT Bombay'],
        companies: ['Flipkart'],
        skills: ['Payments', 'FinTech', 'SaaS', 'E-commerce'],
        interests: ['Fintech', 'Startups', 'Consumer'],
        hometown: 'Bengaluru, Karnataka',
        highSchool: 'BITS Pilani',
        activities: ['Chess', 'Debate'],
        preferredSectors: ['Fintech', 'SaaS'],
      },
    })

    // One live demo session at a time.
    await prisma.session.deleteMany({ where: { userId: user.id } })

    const sessionToken = randomBytes(32).toString('hex')
    const expires = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7)

    await prisma.session.create({
      data: {
        sessionToken,
        userId: user.id,
        expires,
      },
    })

    const isSecure = new URL(request.url).protocol === 'https:'

    const cookieNames = isSecure
      ? ['__Secure-authjs.session-token', 'authjs.session-token']
      : ['authjs.session-token']

    const headers = new Headers()
    headers.append('Content-Type', 'application/json')
    for (const name of cookieNames) {
      headers.append(
        'Set-Cookie',
        `${name}=${sessionToken}; Path=/; HttpOnly; SameSite=Lax${isSecure ? '; Secure' : ''}; Expires=${expires.toUTCString()}`
      )
    }

    return new Response(
      JSON.stringify({ success: true, redirectTo: '/matches', isDemo: true }),
      { status: 200, headers }
    )
  } catch (error) {
    console.error('Demo sign-in error:', error)
    return Response.json({ message: 'Demo sign-in failed' }, { status: 500 })
  }
}

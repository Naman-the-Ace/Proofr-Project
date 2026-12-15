import { randomBytes } from 'crypto'
import { prisma } from '@/lib/prisma'
import { seedDemoDrafts } from '@/lib/demo-seed'

export const dynamic = 'force-dynamic'

const DEMO_NAME = 'Demo User'
const DEMO_EMAIL_DOMAIN = 'proofr.local'
const DEMO_TTL_HOURS = 24
const DEMO_SESSION_HOURS = 24

function demoModeEnabled(): boolean {
  return process.env.DEMO_MODE?.trim().toLowerCase() === 'true'
}

const DEMO_PROFILE = {
  education: ['IIT Bombay'],
  companies: ['Flipkart'],
  skills: ['Payments', 'FinTech', 'SaaS', 'E-commerce'],
  interests: ['Fintech', 'Startups', 'Consumer'],
  hometown: 'Bengaluru, Karnataka',
  highSchool: 'BITS Pilani',
  activities: ['Chess', 'Debate'],
  preferredSectors: ['Fintech', 'SaaS'],
}

/**
 * Demo accounts are per visitor.
 *
 * A single shared demo user meant two reviewers could not use the tool at
 * the same time, because signing in deleted every other visitor's session.
 * Each visitor now gets their own throwaway account, and the accounts are
 * swept once they go stale.
 */
async function sweepStaleDemoAccounts() {
  try {
    const cutoff = new Date(Date.now() - DEMO_TTL_HOURS * 60 * 60 * 1000)

    const staleProfiles = await prisma.userProfile.findMany({
      where: {
        email: { endsWith: `@${DEMO_EMAIL_DOMAIN}` },
        updatedAt: { lt: cutoff },
      },
      select: { userId: true },
    })

    if (staleProfiles.length === 0) return

    await prisma.user.deleteMany({
      where: { id: { in: staleProfiles.map(profile => profile.userId) } },
    })
  } catch (error) {
    console.error('Demo sweep error:', error)
  }
}

export async function POST(request: Request) {
  // Demo access is opt-in and off unless it is explicitly switched on.
  if (!demoModeEnabled()) {
    return Response.json({ message: 'Not found' }, { status: 404 })
  }

  try {
    await sweepStaleDemoAccounts()

    const suffix = randomBytes(8).toString('hex')
    const email = `demo-${suffix}@${DEMO_EMAIL_DOMAIN}`

    const user = await prisma.user.create({
      data: {
        email,
        name: DEMO_NAME,
      },
    })

    // Give the demo account a profile that actually matches founders, so the
    // reviewer lands on a populated product rather than an empty state.
    const profile = await prisma.userProfile.create({
      data: {
        userId: user.id,
        email,
        name: DEMO_NAME,
        ...DEMO_PROFILE,
      },
    })

    // A few real drafts, so the email and outreach screens have content.
    // They stay in DRAFT because nothing has been sent to any founder.
    await seedDemoDrafts(user.id, profile)

    const sessionToken = randomBytes(32).toString('hex')
    const expires = new Date(Date.now() + DEMO_SESSION_HOURS * 60 * 60 * 1000)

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

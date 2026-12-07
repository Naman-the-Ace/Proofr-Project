import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return Response.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const profile = await prisma.userProfile.findUnique({
      where: { userId: session.user.id },
    })

    // A candidate who has not finished onboarding is a normal state, not a
    // missing resource. Answering 404 here would put a red error in the
    // browser console of every new user on every page that reads the
    // profile, so the empty profile is returned as a valid payload instead.
    if (!profile) {
      return Response.json({
        name: session.user.name || session.user.email || null,
        onboardingComplete: false,
        facts: {
          education: [],
          companies: [],
          skills: [],
          interests: [],
          hometown: '',
          highSchool: '',
          activities: [],
          preferredSectors: [],
        },
      })
    }

    return Response.json({
      name: profile.name,
      onboardingComplete: true,
      facts: {
        education: profile.education,
        companies: profile.companies,
        skills: profile.skills,
        interests: profile.interests,
        hometown: profile.hometown,
        highSchool: profile.highSchool,
        activities: profile.activities,
        preferredSectors: profile.preferredSectors,
      },
    })
  } catch (error) {
    console.error('Profile fetch error:', error)
    return Response.json({ message: 'Failed to fetch profile' }, { status: 500 })
  }
}

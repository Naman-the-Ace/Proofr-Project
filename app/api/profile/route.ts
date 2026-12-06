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

    if (!profile) {
      return Response.json({ message: 'Profile not found' }, { status: 404 })
    }

    return Response.json({
      name: profile.name,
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

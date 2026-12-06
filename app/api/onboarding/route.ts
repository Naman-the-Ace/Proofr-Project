import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return Response.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const data = await request.json()

    const profile = await prisma.userProfile.upsert({
      where: { userId: session.user.id },
      update: {
        education: data.education || undefined,
        companies: data.companies || undefined,
        skills: data.skills || undefined,
        interests: data.interests || undefined,
        hometown: data.hometown || undefined,
        highSchool: data.highSchool || undefined,
        activities: data.activities || undefined,
        preferredSectors: data.preferredSectors || undefined,
      },
      create: {
        userId: session.user.id,
        email: session.user.email!,
        name: session.user.name || undefined,
        image: session.user.image || undefined,
        education: data.education || [],
        companies: data.companies || [],
        skills: data.skills || [],
        interests: data.interests || [],
        hometown: data.hometown || '',
        highSchool: data.highSchool || '',
        activities: data.activities || [],
        preferredSectors: data.preferredSectors || [],
      },
    })

    return Response.json({ success: true, profile })
  } catch (error) {
    console.error('Onboarding error:', error)
    return Response.json({ message: 'Failed to save profile' }, { status: 500 })
  }
}

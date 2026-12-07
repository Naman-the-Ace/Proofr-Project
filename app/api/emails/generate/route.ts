import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { generateColdEmail } from '@/lib/groq'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return Response.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const { founderId, userFacts } = await request.json()

    if (!founderId || !userFacts) {
      return Response.json({ message: 'Missing required fields' }, { status: 400 })
    }

    const [founder, userProfile] = await Promise.all([
      prisma.founder.findUnique({
        where: { id: founderId },
        include: { startup: true },
      }),
      prisma.userProfile.findUnique({
        where: { userId: session.user.id },
      }),
    ])

    if (!founder || !userProfile) {
      return Response.json({ message: 'Founder or user not found' }, { status: 404 })
    }

    // Get match reasons
    const match = await prisma.match.findUnique({
      where: {
        userId_founderId: {
          userId: session.user.id,
          founderId,
        },
      },
    })

    const email = await generateColdEmail({
      userName: userProfile.name || 'User',
      userEducation: userFacts.education || [],
      userCompanies: userFacts.companies || [],
      userSkills: userFacts.skills || [],
      userInterests: userFacts.interests || [],
      userHometown: userFacts.hometown || '',
      userActivities: userFacts.activities || [],
      founderName: founder.fullName,
      founderRole: founder.role,
      companyName: founder.startup.name,
      sector: founder.startup.sector,
      founderEducation: founder.education,
      founderPreviousCompanies: founder.previousCompanies,
      founderSkills: founder.skills,
      matchReasons: match?.reasons || [],
    })

    // Update or create outreach email
    const existingEmail = await prisma.outreachEmail.findFirst({
      where: { userId: session.user.id, founderId },
    })

    if (existingEmail) {
      await prisma.outreachEmail.update({
        where: { id: existingEmail.id },
        data: {
          subject: email.subject,
          body: email.body,
          status: 'DRAFT',
        },
      })
    } else {
      await prisma.outreachEmail.create({
        data: {
          userId: session.user.id,
          founderId,
          subject: email.subject,
          body: email.body,
          status: 'DRAFT',
        },
      })
    }

    return Response.json({
      email,
      subject: email.subject,
      body: email.body,
    })
  } catch (error) {
    console.error('Email generation error:', error)
    return Response.json({ message: 'Failed to generate email' }, { status: 500 })
  }
}

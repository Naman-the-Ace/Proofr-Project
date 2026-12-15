import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { generateColdEmail, isAiConfigured } from '@/lib/groq'
import { generateEmailSchema, parseBody } from '@/lib/validation'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return Response.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const parsed = parseBody(generateEmailSchema, await request.json())
    if (!parsed.ok) {
      return Response.json({ message: parsed.message }, { status: 400 })
    }

    const { founderId } = parsed.data

    const [founder, userProfile] = await Promise.all([
      prisma.founder.findUnique({
        where: { id: founderId },
        include: { startup: true },
      }),
      prisma.userProfile.findUnique({
        where: { userId: session.user.id },
      }),
    ])

    if (!founder) {
      return Response.json({ message: 'Founder not found' }, { status: 404 })
    }

    if (!userProfile) {
      return Response.json(
        { message: 'Complete your profile before generating emails' },
        { status: 409 }
      )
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

    // Candidate facts come exclusively from the authenticated user's persisted
    // profile. Client-supplied facts are never trusted here: a caller could
    // fabricate a shared college or employer that does not exist.
    const facts = {
      education: userProfile.education ?? [],
      companies: userProfile.companies ?? [],
      skills: userProfile.skills ?? [],
      interests: userProfile.interests ?? [],
      hometown: userProfile.hometown ?? '',
      activities: userProfile.activities ?? [],
    }

    const email = await generateColdEmail({
      userName: userProfile.name || 'User',
      userEducation: facts.education || [],
      userCompanies: facts.companies || [],
      userSkills: facts.skills || [],
      userInterests: facts.interests || [],
      userHometown: facts.hometown || '',
      userActivities: facts.activities || [],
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
      aiGenerated: isAiConfigured(),
      note: isAiConfigured()
        ? null
        : 'No AI key is configured, so this draft uses the deterministic template. Edit it before sending.',
    })
  } catch (error) {
    console.error('Email generation error:', error)
    return Response.json({ message: 'Failed to generate email' }, { status: 500 })
  }
}

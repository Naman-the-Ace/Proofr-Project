import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { extractFactsFromResume } from '@/lib/groq'

export async function POST(request: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return Response.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const formData = await request.formData()
    const file = formData.get('file') as File
    const text = formData.get('text') as string

    if (!file || !text) {
      return Response.json({ message: 'Missing file or text' }, { status: 400 })
    }

    // Extract facts using Groq
    const facts = await extractFactsFromResume(text)

    // Store the raw resume text and extracted facts
    await prisma.userProfile.upsert({
      where: { userId: session.user.id },
      update: {
        resumeText: text,
        extractedFacts: facts,
        education: facts.education || [],
        companies: facts.companies || [],
        skills: facts.skills || [],
        interests: facts.interests || [],
        hometown: facts.hometown || '',
        highSchool: facts.highSchool || '',
        activities: facts.activities || [],
      },
      create: {
        userId: session.user.id,
        email: session.user.email!,
        name: session.user.name || undefined,
        image: session.user.image || undefined,
        resumeText: text,
        extractedFacts: facts,
        education: facts.education || [],
        companies: facts.companies || [],
        skills: facts.skills || [],
        interests: facts.interests || [],
        hometown: facts.hometown || '',
        highSchool: facts.highSchool || '',
        activities: facts.activities || [],
      },
    })

    return Response.json({ success: true, facts })
  } catch (error) {
    console.error('Upload error:', error)
    return Response.json({ message: 'Failed to process resume' }, { status: 500 })
  }
}
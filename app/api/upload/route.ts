import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { extractFactsFromResume } from '@/lib/groq'
import pdfParse from 'pdf-parse'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return Response.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const formData = await request.formData()
    const file = formData.get('file') as File
    const bufferBase64 = formData.get('buffer') as string

    if (!file || !bufferBase64) {
      return Response.json({ message: 'Missing file or buffer' }, { status: 400 })
    }

    // Decode buffer and parse PDF on server
    const buffer = Buffer.from(bufferBase64, 'base64')
    const pdfData = await pdfParse(buffer)
    const text = pdfData.text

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
        preferredSectors: [],
      },
    })

    return Response.json({ success: true, facts })
  } catch (error) {
    console.error('Upload error:', error)
    return Response.json({ message: 'Failed to process resume' }, { status: 500 })
  }
}

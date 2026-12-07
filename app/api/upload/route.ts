import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { extractFactsFromResume } from '@/lib/groq'
import pdfParse from 'pdf-parse'

export const dynamic = 'force-dynamic'

const MAX_PDF_BYTES = 3.5 * 1024 * 1024

export async function POST(request: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return Response.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const formData = await request.formData()
    const file = formData.get('file')
    const bufferBase64 = formData.get('buffer')

    let buffer: Buffer | null = null

    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_PDF_BYTES) {
        return Response.json(
          { message: 'Resume is too large. Please upload a PDF under 3.5MB.' },
          { status: 413 }
        )
      }
      buffer = Buffer.from(await file.arrayBuffer())
    } else if (typeof bufferBase64 === 'string' && bufferBase64.length > 0) {
      buffer = Buffer.from(bufferBase64, 'base64')
    }

    if (!buffer) {
      return Response.json({ message: 'Missing file or buffer' }, { status: 400 })
    }

    if (buffer.length > MAX_PDF_BYTES) {
      return Response.json(
        { message: 'Resume is too large. Please upload a PDF under 3.5MB.' },
        { status: 413 }
      )
    }

    // Reject anything that is not actually a PDF before handing it to the
    // parser.
    if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
      return Response.json(
        { message: 'That file does not look like a PDF.' },
        { status: 400 }
      )
    }

    let text = ''
    try {
      const pdfData = await pdfParse(buffer)
      text = pdfData.text || ''
    } catch (parseError) {
      // A malformed or unusual PDF is the user's file, not a server fault.
      // Answering 500 would make the browser console look broken; a clear
      // 422 tells them what to do instead.
      console.error('PDF parse failed:', parseError)
      return Response.json(
        {
          message:
            'We could not read that PDF. It may be corrupted, password protected, or an image-only scan. Please try a different file, or fill in your details manually.',
        },
        { status: 422 }
      )
    }

    if (!text || text.trim().length < 40) {
      return Response.json(
        {
          message:
            'We could not read any text from that PDF. Scanned or image-only resumes are not supported yet, so please fill in your details manually.',
        },
        { status: 422 }
      )
    }

    const facts = await extractFactsFromResume(text)

    if (!facts || typeof facts !== 'object') {
      return Response.json(
        { message: 'We could not extract facts from that resume. Please try again or fill in your details manually.' },
        { status: 502 }
      )
    }

    const education = Array.isArray(facts.education) ? facts.education : []
    const companies = Array.isArray(facts.companies) ? facts.companies : []
    const skills = Array.isArray(facts.skills) ? facts.skills : []
    const interests = Array.isArray(facts.interests) ? facts.interests : []
    const activities = Array.isArray(facts.activities) ? facts.activities : []
    const hometown = typeof facts.hometown === 'string' ? facts.hometown : ''
    const highSchool = typeof facts.highSchool === 'string' ? facts.highSchool : ''

    await prisma.userProfile.upsert({
      where: { userId: session.user.id },
      update: {
        resumeText: text,
        extractedFacts: facts as object,
        education,
        companies,
        skills,
        interests,
        hometown,
        highSchool,
        activities,
      },
      create: {
        userId: session.user.id,
        email: session.user.email!,
        name: session.user.name || undefined,
        image: session.user.image || undefined,
        resumeText: text,
        extractedFacts: facts as object,
        education,
        companies,
        skills,
        interests,
        hometown,
        highSchool,
        activities,
        preferredSectors: [],
      },
    })

    return Response.json({ success: true, facts })
  } catch (error) {
    console.error('Upload error:', error)
    return Response.json({ message: 'Failed to process resume' }, { status: 500 })
  }
}

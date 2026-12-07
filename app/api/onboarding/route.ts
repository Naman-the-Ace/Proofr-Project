import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { onboardingSchema, parseBody } from '@/lib/validation'
import type { Prisma } from '@prisma/client'

export const dynamic = 'force-dynamic'

function nonEmptyStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  const cleaned = value.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
  return cleaned.length > 0 ? cleaned : undefined
}

function nonEmptyString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

export async function POST(request: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return Response.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const parsed = parseBody(onboardingSchema, await request.json())
    if (!parsed.ok) {
      return Response.json({ message: parsed.message }, { status: 400 })
    }

    const data = parsed.data

    // Only overwrite a field when the client actually sent a meaningful value.
    // An empty array must never wipe facts that were extracted from the resume.
    const update: Prisma.UserProfileUpdateInput = {}

    const education = nonEmptyStringArray(data.education)
    if (education) update.education = education

    const companies = nonEmptyStringArray(data.companies)
    if (companies) update.companies = companies

    const skills = nonEmptyStringArray(data.skills)
    if (skills) update.skills = skills

    const interests = nonEmptyStringArray(data.interests)
    if (interests) update.interests = interests

    const activities = nonEmptyStringArray(data.activities)
    if (activities) update.activities = activities

    const preferredSectors = nonEmptyStringArray(data.preferredSectors)
    if (preferredSectors) update.preferredSectors = preferredSectors

    const hometown = nonEmptyString(data.hometown)
    if (hometown) update.hometown = hometown

    const highSchool = nonEmptyString(data.highSchool)
    if (highSchool) update.highSchool = highSchool

    const profile = await prisma.userProfile.upsert({
      where: { userId: session.user.id },
      update,
      create: {
        userId: session.user.id,
        email: session.user.email!,
        name: session.user.name || undefined,
        image: session.user.image || undefined,
        education: nonEmptyStringArray(data.education) ?? [],
        companies: nonEmptyStringArray(data.companies) ?? [],
        skills: nonEmptyStringArray(data.skills) ?? [],
        interests: nonEmptyStringArray(data.interests) ?? [],
        hometown: nonEmptyString(data.hometown) ?? '',
        highSchool: nonEmptyString(data.highSchool) ?? '',
        activities: nonEmptyStringArray(data.activities) ?? [],
        preferredSectors: nonEmptyStringArray(data.preferredSectors) ?? [],
      },
    })

    return Response.json({ success: true, profile })
  } catch (error) {
    console.error('Onboarding error:', error)
    return Response.json({ message: 'Failed to save profile' }, { status: 500 })
  }
}

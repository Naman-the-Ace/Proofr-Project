import { z } from 'zod'

export type ExtractedFacts = {
  education: string[]
  companies: string[]
  skills: string[]
  interests: string[]
  hometown: string
  highSchool: string
  activities: string[]
}

export type GeneratedEmail = {
  subject: string
  body: string
}

export const generatedEmailSchema = z.object({
  subject: z.string().trim().min(1).max(300),
  body: z.string().trim().min(1).max(20000),
})

/*
 * The deterministic fallback email. Used when no Groq key is configured and
 * when the model returns unusable output. It must respect the same rule as
 * the model prompt: never invent a shared background that does not exist.
 */
export function buildFallbackEmail(
  params: {
    userName: string
    userCompanies: string[]
    sector: string
    founderName: string
    companyName: string
    matchReasons: string[]
  },
  sharedBackground: boolean
): GeneratedEmail {
  const userContext = params.userCompanies[0]?.split(',')[0] || 'professional'

  if (!sharedBackground) {
    // Honest expression of interest without inventing a shared background.
    return {
      subject: `${params.companyName} | ${params.userName} interested in ${params.sector}`,
      body: `Hi ${params.founderName},\n\nI am a ${userContext} interested in ${params.sector.toLowerCase()}, and I would value your perspective on the problem ${params.companyName} is solving. Would you be open to a 15-minute call?\n\nBest,\n${params.userName}`,
    }
  }

  return {
    subject: `${params.matchReasons[0] || 'Connection'} | ${params.userName} interested in ${params.companyName}`,
    body: `Hi ${params.founderName},\n\nI noticed we ${params.matchReasons[0]?.toLowerCase() || 'share a background'}. As a ${userContext} interested in ${params.sector}, I would value your perspective on ${params.companyName}.\n\nWould you be open to a 15-min call to discuss your journey? I'd love to learn from your experience.\n\nBest,\n${params.userName}`,
  }
}

/**
 * Validates model output against a strict schema. Returns null when the model
 * produced malformed output so the caller can fall back to the deterministic
 * template instead of sending garbage to a founder.
 */
export function validateGeneratedEmail(value: unknown): GeneratedEmail | null {
  const result = generatedEmailSchema.safeParse(value)
  if (!result.success) return null
  return result.data
}

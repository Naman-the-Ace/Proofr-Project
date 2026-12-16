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

function sharedReasonOpening(reason: string): string {
  if (reason.startsWith('Same college:')) {
    return `I noticed we share a connection to ${reason.slice('Same college:'.length).trim()}.`
  }
  if (reason.startsWith('Worked at:')) {
    return `I noticed we both have experience at ${reason.slice('Worked at:'.length).trim()}.`
  }
  if (reason.startsWith('From ')) {
    return `I noticed we share a hometown connection to ${reason.slice('From '.length).trim()}.`
  }
  if (reason.startsWith('Same state:')) {
    return `I noticed we both have roots in ${reason.slice('Same state:'.length).trim()}.`
  }
  if (reason.startsWith('Skills:')) {
    return `I noticed ${reason.slice('Skills:'.length).trim()} is part of both of our backgrounds.`
  }
  if (reason.startsWith('Interests:')) {
    return `I noticed we share an interest in ${reason.slice('Interests:'.length).trim()}.`
  }
  return 'I noticed we share a professional connection.'
}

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
    body: `Hi ${params.founderName},\n\n${sharedReasonOpening(params.matchReasons[0] || '')} As a ${userContext} interested in ${params.sector}, I would value your perspective on ${params.companyName}.\n\nWould you be open to a 15-min call to discuss your journey? I'd love to learn from your experience.\n\nBest,\n${params.userName}`,
  }
}

export interface EmailGrounding {
  sharedBackground: boolean
  sharedReasons?: string[]
}

const UNSUPPORTED_SHARED_CLAIMS = [
  /\bwe\s+(?:both|share|have\s+both)\b/i,
  /\bfellow\s+[\w\s-]{0,60}\balum(?:ni|nus|na)?\b/i,
  /\bour\s+(?:shared|time\s+at|alma\s+mater)\b/i,
  /\b(?:same|shared)\s+(?:college|university|employer|company|hometown|state|skills?|interests?|background)\b/i,
  /\byou(?:'re|\s+are)\s+also\s+from\b/i,
  /\bwe\s+(?:studied|worked)\s+(?:at|together)\b/i,
  /\bboth\s+(?:attended|studied|worked|from)\b/i,
]

function evidenceTerms(reason: string): string[] {
  const value = reason
    .replace(/^(?:Same college:|Worked at:|Same state:|From\s+|Skills:|Interests:)/, '')
    .trim()

  return [value, ...value.split(',').map(part => part.trim())]
    .filter((term, index, terms) => term.length >= 2 && terms.indexOf(term) === index)
}

function containsTerm(text: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, 'i').test(text)
}

/**
 * Validates both the response shape and the grounding guarantees that can be
 * checked deterministically. Unsupported relationship claims and drafts that
 * omit the supplied shared evidence fall back to the deterministic writer.
 */
export function validateGeneratedEmail(
  value: unknown,
  grounding?: EmailGrounding
): GeneratedEmail | null {
  const result = generatedEmailSchema.safeParse(value)
  if (!result.success) return null

  if (grounding) {
    const output = `${result.data.subject}\n${result.data.body}`

    if (!grounding.sharedBackground) {
      if (UNSUPPORTED_SHARED_CLAIMS.some(pattern => pattern.test(output))) return null
    } else if (grounding.sharedReasons && grounding.sharedReasons.length > 0) {
      const opening = result.data.body.slice(0, 400)
      const terms = grounding.sharedReasons.flatMap(evidenceTerms)
      if (!terms.some(term => containsTerm(opening, term))) return null
    }
  }

  return result.data
}

import Groq from 'groq-sdk'
import { DEFAULT_TEMPLATES, getDefaultTemplate, renderTemplate, EmailTemplate } from './templates'
import { extractJsonObject } from './json'
import { hasSharedBackground } from './matching'
import { ensureSignOff } from './outreach-body'
import { buildFallbackEmail, validateGeneratedEmail, GeneratedEmail, ExtractedFacts } from './email-output'

/*
 * The Groq client is created lazily. Constructing it at module load throws
 * when GROQ_API_KEY is absent (groq-sdk requires the key up front), which
 * would break imports in any environment that has not configured the key -
 * including unit tests. The tool stays usable without a key because
 * generateColdEmail falls back to the deterministic template.
 */
let groqClient: Groq | null = null

function getGroqClient(): Groq {
  if (!groqClient) {
    if (!process.env.GROQ_API_KEY?.trim()) {
      throw new Error('GROQ_API_KEY is not configured; email generation falls back to the deterministic template.')
    }
    groqClient = new Groq({ apiKey: process.env.GROQ_API_KEY })
  }
  return groqClient
}

const MODEL = process.env.GROQ_MODEL || 'qwen/qwen3.8-27b'

const FALLBACK_MODELS = ['qwen/qwen3.8-27b', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b']

/**
 * Whether the AI writer is available. Without a key the tool still works:
 * it falls back to the deterministic template, which is the same path the
 * model failure already used.
 */
export function isAiConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY?.trim())
}

type JsonCompletionParams = {
  messages: { role: 'system' | 'user'; content: string }[]
  temperature: number
  maxTokens: number
}

async function createJsonCompletion(params: JsonCompletionParams): Promise<string> {
  const models = [MODEL, ...FALLBACK_MODELS.filter((model) => model !== MODEL)]
  let lastError: unknown

  for (const model of models) {
    try {
      const completion = await getGroqClient().chat.completions.create({
        messages: params.messages,
        model,
        temperature: params.temperature,
        max_tokens: params.maxTokens,
        response_format: { type: 'json_object' },
      })
      return completion.choices[0].message.content || ''
    } catch (error) {
      lastError = error
    }
  }

  try {
    const completion = await getGroqClient().chat.completions.create({
      messages: params.messages,
      model: MODEL,
      temperature: params.temperature,
      max_tokens: params.maxTokens,
    })
    return extractJsonObject(completion.choices[0].message.content || '')
  } catch {
    throw lastError
  }
}

export async function extractFactsFromResume(resumeText: string): Promise<ExtractedFacts> {
  const prompt = `
You are an expert at extracting structured information from resumes. Extract the following facts from the resume text below.

Return ONLY valid JSON with these exact keys:
{
  "education": ["degree, institution, year"],
  "companies": ["company name, role, duration"],
  "skills": ["skill1", "skill2", ...],
  "interests": ["interest1", "interest2", ...],
  "hometown": "city, state",
  "highSchool": "high school name, location",
  "activities": ["activity1", "activity2", ...]
}

If a field is not found, return an empty array or empty string.

Resume text:
${resumeText}
`

  const content = await createJsonCompletion({
    messages: [
      { role: 'system', content: 'You extract structured data from resumes. Return only valid JSON.' },
      { role: 'user', content: prompt },
    ],
    temperature: 0.1,
    maxTokens: 1000,
  })

  try {
    return JSON.parse(content || '{}')
  } catch {
    return {
      education: [],
      companies: [],
      skills: [],
      interests: [],
      hometown: '',
      highSchool: '',
      activities: [],
    }
  }
}

export async function generateColdEmail(params: {
  userName: string
  userEducation: string[]
  userCompanies: string[]
  userSkills: string[]
  userInterests: string[]
  userHometown: string
  userActivities: string[]
  founderName: string
  founderRole: string
  companyName: string
  sector: string
  founderEducation: string[]
  founderPreviousCompanies: string[]
  founderSkills: string[]
  matchReasons: string[]
  templateId?: string
}): Promise<{ subject: string; body: string }> {
  // Get template
  const template = params.templateId 
    ? DEFAULT_TEMPLATES.find(t => t.id === params.templateId) 
    : getDefaultTemplate()
  
  if (!template) {
    throw new Error('Template not found')
  }

  // Build variables for template
  const primaryCommonality = params.matchReasons[0] || 'share a background'
  const userContext = params.userCompanies[0]?.split(',')[0] || 'professional'
  
  const variables = {
    userName: params.userName,
    founderName: params.founderName,
    companyName: params.companyName,
    sector: params.sector,
    commonality: primaryCommonality,
    userContext,
    college: params.userEducation.find(e => params.founderEducation.some(f => f.toLowerCase().includes(e.toLowerCase()))) || 'our university',
    previousCompany: params.userCompanies.find(c => params.founderPreviousCompanies.some(f => f.toLowerCase().includes(c.toLowerCase()))) || 'our previous company',
    hometown: params.userHometown,
    skills: params.userSkills.filter(s => params.founderSkills.includes(s)).slice(0, 3).join(', '),
  }

  // If using default template, use AI generation with template as guide.
  // With no API key the tool stays usable: it falls back to the
  // deterministic email instead of failing.
  if (template.id === 'cold-outreach-v1' || !params.templateId) {
    let generated: GeneratedEmail
    if (isAiConfigured()) {
      const ai = await generateAIColdEmail(params)
      generated = validateGeneratedEmail(ai) ?? buildFallbackEmail(params, hasSharedBackground(params.matchReasons))
    } else {
      generated = buildFallbackEmail(params, hasSharedBackground(params.matchReasons))
    }

    return {
      subject: generated.subject,
      body: ensureSignOff(generated.body, params.userName),
    }
  }

  // For custom templates, render with variables
  const rendered = renderTemplate(template, variables)
  return validateGeneratedEmail(rendered) ?? rendered
}

async function generateAIColdEmail(params: {
  userName: string
  userEducation: string[]
  userCompanies: string[]
  userSkills: string[]
  userInterests: string[]
  userHometown: string
  userActivities: string[]
  founderName: string
  founderRole: string
  companyName: string
  sector: string
  founderEducation: string[]
  founderPreviousCompanies: string[]
  founderSkills: string[]
  matchReasons: string[]
}): Promise<{ subject: string; body: string }> {
  const userBackground = `
Education: ${params.userEducation.join(', ') || 'Not specified'}
Companies: ${params.userCompanies.join(', ') || 'Not specified'}
Skills: ${params.userSkills.join(', ') || 'Not specified'}
Interests: ${params.userInterests.join(', ') || 'Not specified'}
Hometown: ${params.userHometown || 'Not specified'}
Activities: ${params.userActivities.join(', ') || 'Not specified'}
`

  const founderBackground = `
Company: ${params.companyName} (${params.sector})
Role: ${params.founderRole}
Education: ${params.founderEducation.join(', ') || 'Not specified'}
Previous: ${params.founderPreviousCompanies.join(', ') || 'Not specified'}
Skills: ${params.founderSkills.join(', ') || 'Not specified'}
`

  const prompt = `
You are writing a cold email from ${params.userName} to ${params.founderName}.

USER BACKGROUND:
${userBackground}

FOUNDER BACKGROUND:
${founderBackground}

COMMONALITIES FOUND: ${params.matchReasons.join('; ')}

${
  hasSharedBackground(params.matchReasons)
    ? `Write a concise, personal cold email (max 120 words) that:
1. Opens with the SPECIFIC shared commonality (the first sentence must reference it)
2. Shows genuine interest in their company (mention something specific about the company)
3. Has a clear, low-friction ask (15-min call / coffee chat)
4. Sounds human, not templated - NO "I hope this email finds you well" or generic openings
5. Ends with exactly "Best," on its own line and the user's name on the line after it

Subject line format: [Commonality] | ${params.userName} interested in ${params.companyName}`
    : `IMPORTANT: You have NO shared background with this founder. The list above contains only situational reasons (such as the company's city, sector or stage). You must NOT claim a shared college, employer, hometown or interest, and you must not use the word "both", "we both", or "we have both".

Write a concise, personal cold email (max 120 words) that:
1. Opens with a genuine, specific reason for writing to THIS founder - what they are building, what their company does, or why their work interests the sender
2. Names the company and what it does in a way that shows real understanding
3. Makes a clear, low-friction ask (a 15-minute chat about their journey)
4. Sounds human, not templated - NO "I hope this email finds you well" or generic openings
5. Ends with exactly "Best," on its own line and the user's name on the line after it

Subject line format: [Reason for writing] | ${params.userName} interested in ${params.companyName}`
}

Return ONLY valid JSON:
{
  "subject": "subject line here",
  "body": "email body here"
}
`

  const content = await createJsonCompletion({
    messages: [
      { role: 'system', content: 'You write personalized cold emails. Return only valid JSON.' },
      { role: 'user', content: prompt },
    ],
    temperature: 0.7,
    maxTokens: 500,
  })

  try {
    return JSON.parse(content || '{}')
  } catch {
    // The deterministic fallback must respect the same rule: no invented
    // overlap when there is no shared background.
    return buildFallbackEmail(params, hasSharedBackground(params.matchReasons))
  }
}

export async function generateColdEmailWithTemplate(
  params: Parameters<typeof generateColdEmail>[0],
  template: EmailTemplate
): Promise<{ subject: string; body: string }> {
  const primaryCommonality = params.matchReasons[0] || 'share a background'
  const userContext = params.userCompanies[0]?.split(',')[0] || 'professional'
  
  const variables = {
    userName: params.userName,
    founderName: params.founderName,
    companyName: params.companyName,
    sector: params.sector,
    commonality: primaryCommonality,
    userContext,
    college: params.userEducation.find(e => params.founderEducation.some(f => f.toLowerCase().includes(e.toLowerCase()))) || 'our university',
    previousCompany: params.userCompanies.find(c => params.founderPreviousCompanies.some(f => f.toLowerCase().includes(c.toLowerCase()))) || 'our previous company',
    hometown: params.userHometown,
    skills: params.userSkills.filter(s => params.founderSkills.includes(s)).slice(0, 3).join(', '),
  }

  return renderTemplate(template, variables)
}

export type { EmailTemplate } from './templates'
export { DEFAULT_TEMPLATES, getDefaultTemplate, renderTemplate } from './templates'

export default groqClient
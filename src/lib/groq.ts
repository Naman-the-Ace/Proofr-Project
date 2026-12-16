import Groq from 'groq-sdk'
import { DEFAULT_TEMPLATES, getDefaultTemplate, renderTemplate, EmailTemplate } from './templates'
import { extractJsonObject } from './json'
import { isSharedBackgroundReason } from './matching'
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
  companyDescription: string
  companySubSector: string
  companyLocation: string
  founderEducation: string[]
  founderPreviousCompanies: string[]
  founderSkills: string[]
  matchReasons: string[]
  templateId?: string
}): Promise<{ subject: string; body: string; aiGenerated: boolean }> {
  // Get template
  const template = params.templateId 
    ? DEFAULT_TEMPLATES.find(t => t.id === params.templateId) 
    : getDefaultTemplate()
  
  if (!template) {
    throw new Error('Template not found')
  }

  const sharedReasons = params.matchReasons.filter(isSharedBackgroundReason)
  const sharedBackground = sharedReasons.length > 0
  const evidenceValue = (prefix: string) =>
    sharedReasons.find(reason => reason.startsWith(prefix))?.slice(prefix.length).trim() || ''

  // Template variables come from the same computed evidence as the prompt,
  // never from placeholders such as "our university".
  const variables = {
    userName: params.userName,
    founderName: params.founderName,
    companyName: params.companyName,
    sector: params.sector,
    commonality: sharedReasons[0] || params.matchReasons[0] || 'share a background',
    userContext: params.userCompanies[0]?.split(',')[0] || 'professional',
    college: evidenceValue('Same college:'),
    previousCompany: evidenceValue('Worked at:'),
    hometown: evidenceValue('From '),
    skills: evidenceValue('Skills:'),
  }

  // If using default template, use AI generation with template as guide.
  // Provider failures and output that fails schema/grounding validation use
  // the same deterministic, evidence-based fallback as a missing API key.
  if (template.id === 'cold-outreach-v1' || !params.templateId) {
    let generated: GeneratedEmail
    let aiGenerated = false
    if (isAiConfigured()) {
      try {
        const ai = await generateAIColdEmail(params)
        const validated = validateGeneratedEmail(ai, { sharedBackground, sharedReasons })
        if (validated) {
          generated = validated
          aiGenerated = true
        } else {
          generated = buildFallbackEmail(params, sharedBackground)
        }
      } catch {
        generated = buildFallbackEmail(params, sharedBackground)
      }
    } else {
      generated = buildFallbackEmail(params, sharedBackground)
    }

    return {
      subject: generated.subject,
      body: ensureSignOff(generated.body, params.userName),
      aiGenerated,
    }
  }

  const requiredEvidence: Record<string, keyof typeof variables | undefined> = {
    'alumni-connection': 'college',
    'former-colleague': 'previousCompany',
    'hometown-connection': 'hometown',
    'skill-based': 'skills',
  }
  const evidenceKey = requiredEvidence[template.id]

  // A relationship-specific template is not allowed to manufacture its
  // required relationship. Use the honest fallback when evidence is absent.
  if (evidenceKey && !variables[evidenceKey]) {
    const generated = buildFallbackEmail(params, sharedBackground)
    return {
      subject: generated.subject,
      body: ensureSignOff(generated.body, params.userName),
      aiGenerated: false,
    }
  }

  const rendered = renderTemplate(template, variables)
  return { ...(validateGeneratedEmail(rendered) ?? rendered), aiGenerated: false }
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
  companyDescription: string
  companySubSector: string
  companyLocation: string
  founderEducation: string[]
  founderPreviousCompanies: string[]
  founderSkills: string[]
  matchReasons: string[]
}): Promise<{ subject: string; body: string }> {
  const sharedReasons = params.matchReasons.filter(isSharedBackgroundReason)
  const situationalReasons = params.matchReasons.filter(reason => !isSharedBackgroundReason(reason))
  const sharedBackground = sharedReasons.length > 0

  const userBackground = `
Education: ${params.userEducation.join(', ') || 'Not specified'}
Companies: ${params.userCompanies.join(', ') || 'Not specified'}
Skills: ${params.userSkills.join(', ') || 'Not specified'}
Interests: ${params.userInterests.join(', ') || 'Not specified'}
Hometown: ${params.userHometown || 'Not specified'}
Activities: ${params.userActivities.join(', ') || 'Not specified'}
`

  const founderBackground = `
Company: ${params.companyName}
Sector: ${params.sector}
Sub-sector: ${params.companySubSector || 'Not specified'}
Company description: ${params.companyDescription || 'Not specified'}
Company location: ${params.companyLocation || 'Not specified'}
Founder role: ${params.founderRole}
Founder education: ${params.founderEducation.join(', ') || 'Not specified'}
Founder previous companies: ${params.founderPreviousCompanies.join(', ') || 'Not specified'}
Founder skills: ${params.founderSkills.join(', ') || 'Not specified'}
`

  const prompt = `
You are writing a cold email from ${params.userName} to ${params.founderName}.

USER BACKGROUND (source facts):
${userBackground}

FOUNDER AND COMPANY BACKGROUND (source facts):
${founderBackground}

SHARED-BACKGROUND EVIDENCE (only these facts may be described as shared):
${sharedReasons.join('; ') || 'None'}

SITUATIONAL CONTEXT (never describe these as a shared background):
${situationalReasons.join('; ') || 'None'}

GROUNDING RULES:
- Use only the facts above. Do not invent products, achievements, metrics, experiences, relationships or company details.
- Do not claim the sender has followed the company, met the founder or worked with them unless that is explicitly stated above.
- If a useful detail is marked "Not specified", write more generally instead of guessing.

${
  sharedBackground
    ? `Write a concise, personal cold email (max 120 words) that:
1. Opens by referencing one item from SHARED-BACKGROUND EVIDENCE in the first sentence; do not add another shared fact
2. Shows genuine interest using only the supplied company facts
3. Has a clear, low-friction ask (15-min call / coffee chat)
4. Sounds human, not templated - NO "I hope this email finds you well" or generic openings
5. Ends with exactly "Best," on its own line and the user's name on the line after it

Subject line format: [Commonality] | ${params.userName} interested in ${params.companyName}`
    : `IMPORTANT: There is NO shared-background evidence. You must NOT claim a shared college, employer, hometown, skill, interest or relationship, and you must not use phrases such as "we both", "we share", "fellow alum" or "our time at".

Write a concise, personal cold email (max 120 words) that:
1. Opens with a genuine reason for writing to THIS founder using only the supplied company facts or situational context
2. Names the company without inventing details about what it does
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
      {
        role: 'system',
        content: 'You write personalized cold emails using only supplied evidence. Never fabricate a fact or relationship. Return only valid JSON.',
      },
      { role: 'user', content: prompt },
    ],
    temperature: 0.7,
    maxTokens: 500,
  })

  try {
    return JSON.parse(content || '{}')
  } catch {
    return buildFallbackEmail(params, sharedBackground)
  }
}

export async function generateColdEmailWithTemplate(
  params: Parameters<typeof generateColdEmail>[0],
  template: EmailTemplate
): Promise<{ subject: string; body: string; aiGenerated: boolean }> {
  return generateColdEmail({ ...params, templateId: template.id })
}

export type { EmailTemplate } from './templates'
export { DEFAULT_TEMPLATES, getDefaultTemplate, renderTemplate } from './templates'

export default groqClient
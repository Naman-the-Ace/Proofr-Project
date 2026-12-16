import 'groq-sdk/shims/node'
import { extractJsonObject } from '@/lib/json'
import { validateGeneratedEmail, buildFallbackEmail } from '../email-output'

describe('extractJsonObject', () => {
  it('returns a plain JSON object unchanged', () => {
    expect(extractJsonObject('{"subject":"hi","body":"there"}')).toBe(
      '{"subject":"hi","body":"there"}'
    )
  })

  it('strips markdown code fences', () => {
    expect(extractJsonObject('```json\n{"subject":"hi"}\n```')).toBe('{"subject":"hi"}')
  })

  it('strips fences without a language tag', () => {
    expect(extractJsonObject('```\n{"subject":"hi"}\n```')).toBe('{"subject":"hi"}')
  })

  it('extracts the object out of surrounding prose', () => {
    const text = 'Sure! Here is the email you asked for:\n{"subject":"hi","body":"there"}\nHope that helps.'
    expect(extractJsonObject(text)).toBe('{"subject":"hi","body":"there"}')
  })

  it('returns an empty object when there is no JSON at all', () => {
    expect(extractJsonObject('no json here')).toBe('{}')
  })

  it('returns an empty object when the JSON object is inverted', () => {
    expect(extractJsonObject('} not json {')).toBe('{}')
  })
})

describe('buildFallbackEmail', () => {
  const params = {
    userName: 'Aarav Sharma',
    userCompanies: ['Flipkart'],
    sector: 'Fintech',
    founderName: 'Priya Mehta',
    companyName: 'Vahan',
    matchReasons: ['Same college: iit bombay'],
  }

  it('does not invent a shared background when none exists', () => {
    const email = buildFallbackEmail(params, false)

    expect(email.body).not.toMatch(/we both|we have both|share a background/i)
    expect(email.body).not.toContain('following')
    expect(email.subject).toContain('Vahan')
    expect(email.body).toContain('Best,\nAarav Sharma')
  })

  it('references the genuine shared background when one exists', () => {
    const email = buildFallbackEmail(params, true)

    expect(email.body).toContain('share a connection to iit bombay')
    expect(email.body).not.toContain('I noticed we same college')
    expect(email.subject).toContain('Same college: iit bombay')
    expect(email.body).toContain('Best,\nAarav Sharma')
  })
})

describe('validateGeneratedEmail', () => {
  it('accepts a valid subject and body', () => {
    const result = validateGeneratedEmail({
      subject: 'Vahan | Aarav Sharma interested in Fintech',
      body: 'Hi Priya,\n\nBest,\nAarav Sharma',
    })
    expect(result).toEqual({
      subject: 'Vahan | Aarav Sharma interested in Fintech',
      body: 'Hi Priya,\n\nBest,\nAarav Sharma',
    })
  })

  it('rejects a missing subject', () => {
    expect(validateGeneratedEmail({ body: 'Hi Priya' })).toBeNull()
  })

  it('rejects a missing body', () => {
    expect(validateGeneratedEmail({ subject: 'Hi' })).toBeNull()
  })

  it('rejects non-string fields', () => {
    expect(validateGeneratedEmail({ subject: 123, body: 'Hi' })).toBeNull()
    expect(validateGeneratedEmail({ subject: 'Hi', body: null })).toBeNull()
  })

  it('rejects an overlong body', () => {
    expect(validateGeneratedEmail({ subject: 'Hi', body: 'x'.repeat(20001) })).toBeNull()
  })

  it('rejects null and non-objects', () => {
    expect(validateGeneratedEmail(null)).toBeNull()
    expect(validateGeneratedEmail('not an object')).toBeNull()
    expect(validateGeneratedEmail(undefined)).toBeNull()
  })

  it('rejects an invented shared relationship when no shared evidence exists', () => {
    const result = validateGeneratedEmail(
      {
        subject: 'IIT Bombay connection',
        body: 'Hi Priya,\n\nWe both studied at IIT Bombay. Would you be open to a call?',
      },
      { sharedBackground: false, sharedReasons: [] }
    )

    expect(result).toBeNull()
  })

  it('accepts a company-interest draft when no shared evidence exists', () => {
    const email = {
      subject: 'Vahan | Aarav Sharma interested in Mobility',
      body: 'Hi Priya,\n\nI am interested in Vahan and would value your perspective on mobility. Would you be open to a call?',
    }

    expect(validateGeneratedEmail(email, {
      sharedBackground: false,
      sharedReasons: [],
    })).toEqual(email)
  })

  it('requires the opening to reference supplied shared evidence', () => {
    const grounding = {
      sharedBackground: true,
      sharedReasons: ['Same college: iit bombay'],
    }
    const grounded = {
      subject: 'IIT Bombay | Aarav Sharma interested in Vahan',
      body: 'Hi Priya,\n\nI noticed we share a connection to IIT Bombay. Would you be open to a call?',
    }

    expect(validateGeneratedEmail(grounded, grounding)).toEqual(grounded)
    expect(validateGeneratedEmail({
      ...grounded,
      body: 'Hi Priya,\n\nI am interested in Vahan. Would you be open to a call?',
    }, grounding)).toBeNull()
  })
})

describe('generateColdEmail deterministic safeguards', () => {
  const originalKey = process.env.GROQ_API_KEY
  const params = {
    userName: 'Aarav Sharma',
    userEducation: ['IIT Bombay'],
    userCompanies: ['Flipkart'],
    userSkills: ['Payments'],
    userInterests: ['Fintech'],
    userHometown: 'Bengaluru, Karnataka',
    userActivities: [],
    founderName: 'Priya Mehta',
    founderRole: 'CEO',
    companyName: 'Vahan',
    sector: 'Mobility',
    companyDescription: 'Mobility platform',
    companySubSector: 'Logistics',
    companyLocation: 'Bengaluru, Karnataka',
    founderEducation: [],
    founderPreviousCompanies: [],
    founderSkills: [],
    matchReasons: [],
  }

  afterEach(() => {
    process.env.GROQ_API_KEY = originalKey
    if (originalKey === undefined) delete process.env.GROQ_API_KEY
  })

  it('reports deterministic fallback rather than claiming AI generation', async () => {
    delete process.env.GROQ_API_KEY
    const { generateColdEmail } = jest.requireActual<typeof import('@/lib/groq')>('@/lib/groq')

    const email = await generateColdEmail(params)

    expect(email.aiGenerated).toBe(false)
    expect(email.body).toContain('Best,\nAarav Sharma')
  })

  it('does not render an alumni template without alumni evidence', async () => {
    delete process.env.GROQ_API_KEY
    const { generateColdEmail } = jest.requireActual<typeof import('@/lib/groq')>('@/lib/groq')

    const email = await generateColdEmail({ ...params, templateId: 'alumni-connection' })

    expect(email.aiGenerated).toBe(false)
    expect(email.body).not.toMatch(/fellow|our university|alum/i)
    expect(email.body).toContain('interested in mobility')
  })
})

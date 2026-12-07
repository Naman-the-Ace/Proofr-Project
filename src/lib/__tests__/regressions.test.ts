jest.unmock('@/lib/onboarding')
jest.unmock('@/lib/tracking')

import {
  addTrackingToEmailBody,
  addTrackingToEmailHtml,
  generateTrackingPixelUrl,
  resolveTrackingBaseUrl,
} from '@/lib/tracking'
import { getOnboardingProgress } from '@/lib/onboarding'
import { exportMatchesToCSV } from '@/lib/export'
import { validatePDFFile, MAX_RESUME_BYTES } from '@/lib/pdf-client'
import {
  emailContentSchema,
  generateEmailSchema,
  onboardingSchema,
  parseBody,
  sendToFounderSchema,
} from '@/lib/validation'

const ORIGINAL_APP_URL = process.env.NEXT_PUBLIC_APP_URL

describe('tracking', () => {
  const TEST_APP_URL = 'https://proofr-project-9xxc.vercel.app'

  beforeEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = TEST_APP_URL
  })

  afterEach(() => {
    if (ORIGINAL_APP_URL === undefined) {
      delete process.env.NEXT_PUBLIC_APP_URL
    } else {
      process.env.NEXT_PUBLIC_APP_URL = ORIGINAL_APP_URL
    }
  })

  it('appends the pixel when the html has no closing body tag', () => {
    const result = addTrackingToEmailHtml('<p>Hello</p>', 'email-1')

    expect(result).toContain('/api/track/open/email-1')
    expect(result).toContain('<img')
    expect(result).toMatch(/<img[^>]*\/api\/track\/open\/email-1[^>]*\/>$/)
  })

  it('inserts the pixel before the closing body tag when there is one', () => {
    const result = addTrackingToEmailHtml('<html><body><p>Hi</p></body></html>', 'email-2')

    expect(result).toContain('/api/track/open/email-2')
    expect(result.indexOf('/api/track/open/email-2')).toBeLessThan(result.indexOf('</body>'))
  })

  it('adds the pixel to the plain text body', () => {
    expect(addTrackingToEmailBody('Hello', 'email-3')).toContain('/api/track/open/email-3')
  })

  it('refuses to build a pixel url without a public app url', () => {
    delete process.env.NEXT_PUBLIC_APP_URL
    expect(() => generateTrackingPixelUrl('email-4')).toThrow(/NEXT_PUBLIC_APP_URL/)
  })

  it('refuses to build a pixel url against localhost in production', () => {
    expect(() => resolveTrackingBaseUrl('http://localhost:3000', 'production')).toThrow(
      /public https URL/
    )
  })

  it('allows localhost outside production', () => {
    expect(resolveTrackingBaseUrl('http://localhost:3000', 'development')).toBe(
      'http://localhost:3000'
    )
  })

  it('rejects a missing app url', () => {
    expect(() => resolveTrackingBaseUrl(undefined, 'production')).toThrow(/NEXT_PUBLIC_APP_URL/)
  })
})

describe('getOnboardingProgress', () => {
  it('is zero with no completed steps', () => {
    expect(getOnboardingProgress([])).toBe(0)
  })

  it('counts the three form steps', () => {
    expect(getOnboardingProgress([1])).toBe(33)
    expect(getOnboardingProgress([1, 2])).toBe(67)
  })

  it('reaches 100 once the three form steps are done', () => {
    expect(getOnboardingProgress([1, 2, 3])).toBe(100)
  })

  it('never exceeds 100', () => {
    expect(getOnboardingProgress([1, 2, 3, 4])).toBe(100)
  })
})

describe('csv export', () => {
  const match = {
    founderId: 'f1',
    score: 0.5,
    reasons: ['Same college: IIT Bombay'],
    rank: 1,
    founder: {
      id: 'f1',
      fullName: 'Sharma, Priya',
      role: 'Co-founder',
      emailPattern: 'priya@example.com',
      verifiedEmail: null,
      emailConfidence: 65,
      linkedinUrl: null,
      education: ['IIT Bombay'],
      previousCompanies: [],
      skills: [],
      interests: [],
      hometown: null,
      startup: {
        id: 's1',
        name: 'Acme, Inc.',
        sector: 'Fintech',
        stage: 'Seed',
        locationCity: 'Bengaluru',
        locationState: 'Karnataka',
      },
    },
  }

  it('quotes fields that contain a comma', () => {
    const csv = exportMatchesToCSV([match] as never)

    expect(csv).toContain('"Sharma, Priya"')
    expect(csv).toContain('"Acme, Inc."')
  })

  it('starts with a BOM so Excel reads UTF-8', () => {
    expect(exportMatchesToCSV([match] as never).charCodeAt(0)).toBe(0xfeff)
  })
})

describe('validatePDFFile', () => {
  it('rejects a non-pdf', () => {
    const file = new File(['hello'], 'resume.txt', { type: 'text/plain' })
    expect(validatePDFFile(file).valid).toBe(false)
  })

  it('accepts a pdf under the limit', () => {
    const file = new File(['%PDF-1.4'], 'resume.pdf', { type: 'application/pdf' })
    expect(validatePDFFile(file).valid).toBe(true)
  })

  it('rejects a pdf over the 3.5MB limit', () => {
    const file = {
      type: 'application/pdf',
      size: MAX_RESUME_BYTES + 1,
    } as File

    const result = validatePDFFile(file)
    expect(result.valid).toBe(false)
    expect(result.error).toMatch(/3\.5MB/)
  })
})

describe('request validation', () => {
  it('rejects a generate request without a founder id', () => {
    const result = parseBody(generateEmailSchema, {})
    expect(result.ok).toBe(false)
  })

  it('rejects an empty subject', () => {
    const result = parseBody(emailContentSchema, {
      founderId: 'f1',
      subject: '   ',
      body: 'hello',
    })
    expect(result.ok).toBe(false)
  })

  it('rejects a founder send without explicit confirmation', () => {
    const result = parseBody(sendToFounderSchema, {
      founderId: 'f1',
      subject: 'Hello',
      body: 'Hi there',
    })
    expect(result.ok).toBe(false)
  })

  it('accepts a founder send with confirmation', () => {
    const result = parseBody(sendToFounderSchema, {
      founderId: 'f1',
      subject: 'Hello',
      body: 'Hi there',
      confirm: true,
    })
    expect(result.ok).toBe(true)
  })

  it('rejects an invalid status value', () => {
    const result = parseBody(
      onboardingSchema,
      { hometown: 'Bengaluru, Karnataka', preferredSectors: 'Fintech' }
    )
    expect(result.ok).toBe(false)
  })

  it('accepts a valid onboarding payload', () => {
    const result = parseBody(onboardingSchema, {
      hometown: 'Bengaluru, Karnataka',
      preferredSectors: ['Fintech'],
    })
    expect(result.ok).toBe(true)
  })
})

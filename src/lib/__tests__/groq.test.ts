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

    expect(email.body).toContain('same college: iit bombay')
    expect(email.body).not.toContain('we both')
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
})

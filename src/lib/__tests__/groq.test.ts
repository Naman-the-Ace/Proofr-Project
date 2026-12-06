import { extractJsonObject } from '@/lib/json'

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

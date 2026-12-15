import {
  composeFounderBodies,
  composeTestBodies,
  ensureSignOff,
  escapeHtml,
} from '../outreach-body'

const AMP = String.fromCharCode(38)

describe('escapeHtml', () => {
  it('escapes the characters that can break out of HTML', () => {
    const result = escapeHtml('<script>alert("x") & \'y\'</script>')

    expect(result).toContain(AMP + 'lt;')
    expect(result).toContain(AMP + 'gt;')
    expect(result).toContain(AMP + 'quot;')
    expect(result).toContain(AMP + 'amp;')
    expect(result).not.toContain('<script>')
  })
})

describe('composeFounderBodies', () => {
  const body = 'Hi there\n\nRegards,\nMe'

  it('sends exactly what the candidate wrote', () => {
    expect(composeFounderBodies(body).text).toBe(body)
  })

  it('does not include the product footer', () => {
    expect(composeFounderBodies(body).text).not.toContain('Proofr')
    expect(composeFounderBodies(body).html).not.toContain('Proofr')
  })

  it('does not include a tracking pixel', () => {
    expect(composeFounderBodies(body).text).not.toContain('/api/track/open')
    expect(composeFounderBodies(body).html).not.toContain('/api/track/open')
  })

  it('escapes markup in the body instead of passing it through', () => {
    const result = composeFounderBodies('<b>bold</b>')

    expect(result.html).not.toContain('<b>bold</b>')
    expect(result.html).toContain(AMP + 'lt;b&')
  })

  it('converts newlines to line breaks in the html body', () => {
    expect(composeFounderBodies('one\ntwo').html).toContain('one<br>two')
  })
})

describe('ensureSignOff', () => {
  it('adds the name when the email stops at the closing', () => {
    const result = ensureSignOff('Hi there\n\nWould you be open to a call?\n\nBest,', 'Aarav')

    expect(result).toBe('Hi there\n\nWould you be open to a call?\n\nBest,\nAarav')
  })

  it('adds the closing when there is no sign-off at all', () => {
    const result = ensureSignOff('Hi there\n\nWould you be open to a call?', 'Aarav')

    expect(result).toContain('Best,\nAarav')
  })

  it('leaves an email that already ends with the name alone', () => {
    const body = 'Hi there\n\nBest,\nAarav'

    expect(ensureSignOff(body, 'Aarav')).toBe(body)
  })

  it('does not duplicate a name that is already signed', () => {
    const result = ensureSignOff('Hi\n\nRegards,\nAarav', 'Aarav')

    expect(result.match(/Aarav/g)).toHaveLength(1)
  })

  it('handles a sign-off with no comma', () => {
    const result = ensureSignOff('Hi\n\nThanks', 'Aarav')

    expect(result).toBe('Hi\n\nThanks\nAarav')
  })

  it('returns the body unchanged when there is no name', () => {
    expect(ensureSignOff('Hi\n\nBest,', '')).toBe('Hi\n\nBest,')
  })
})

describe('composeTestBodies', () => {
  const founder = { fullName: 'Priya Sharma', role: 'CEO', startupName: 'Acme' }

  it('keeps the product footer so the candidate can see it', () => {
    const result = composeTestBodies('Hi', founder, 'Same college: IIT', '')

    expect(result.text).toContain('Sent via Proofr Cold Email Tool')
    expect(result.text).toContain('Priya Sharma')
    expect(result.text).toContain('Same college: IIT')
  })

  it('keeps the tracking pixel', () => {
    const pixel = '<img src="https://example.com/api/track/open/e1" />'
    const result = composeTestBodies('Hi', founder, 'N/A', pixel)

    expect(result.text).toContain('/api/track/open/e1')
    expect(result.html).toContain('/api/track/open/e1')
  })
})

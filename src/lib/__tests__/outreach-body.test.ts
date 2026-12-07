import {
  composeFounderBodies,
  composeTestBodies,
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

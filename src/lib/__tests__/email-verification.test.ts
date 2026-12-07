jest.unmock('@/lib/email-verification')

import {
  EMAIL_METHOD,
  describeMethod,
  interpretMxRecords,
  isProvenMailbox,
  scoreAddressEvidence,
} from '@/lib/email-verification'

const MX_HOST = 'mx1.example-mail.com'

function evidence(overrides: Partial<Parameters<typeof scoreAddressEvidence>[0]> = {}) {
  return {
    canonicalPattern: true,
    mx: { hasMx: true, hosts: [MX_HOST] },
    freeMailDomain: false,
    catchAll: 'skipped' as const,
    probe: 'skipped' as const,
    probeHost: null,
    ...overrides,
  }
}

describe('interpretMxRecords', () => {
  it('treats an empty answer as no MX', () => {
    expect(interpretMxRecords([])).toEqual({ hasMx: false, hosts: [] })
    expect(interpretMxRecords(null)).toEqual({ hasMx: false, hosts: [] })
  })

  it('treats an RFC 7505 null MX record as no MX', () => {
    expect(interpretMxRecords([{ exchange: '.', priority: 0 }])).toEqual({
      hasMx: false,
      hosts: [],
    })
  })

  it('treats an empty exchange as no MX', () => {
    expect(interpretMxRecords([{ exchange: '', priority: 0 }])).toEqual({
      hasMx: false,
      hosts: [],
    })
  })

  it('sorts usable hosts by priority and keeps at most three', () => {
    const result = interpretMxRecords([
      { exchange: 'c.mail.com', priority: 30 },
      { exchange: 'a.mail.com', priority: 10 },
      { exchange: 'b.mail.com', priority: 20 },
      { exchange: 'd.mail.com', priority: 40 },
    ])

    expect(result.hasMx).toBe(true)
    expect(result.hosts).toEqual(['a.mail.com', 'b.mail.com', 'c.mail.com'])
  })

  it('drops a null MX record but keeps the real hosts alongside it', () => {
    const result = interpretMxRecords([
      { exchange: '.', priority: 0 },
      { exchange: 'a.mail.com', priority: 10 },
    ])

    expect(result.hasMx).toBe(true)
    expect(result.hosts).toEqual(['a.mail.com'])
  })
})

describe('isProvenMailbox', () => {
  it('is false when no direct probe was run', () => {
    expect(isProvenMailbox(evidence())).toBe(false)
  })

  it('is false when the direct probe was unreachable', () => {
    expect(
      isProvenMailbox(evidence({ probe: 'unreachable', probeHost: MX_HOST }))
    ).toBe(false)
  })

  it('is false when the direct probe was inconclusive', () => {
    expect(
      isProvenMailbox(evidence({ probe: 'inconclusive', probeHost: MX_HOST }))
    ).toBe(false)
  })

  it('is false when the direct probe rejected the address', () => {
    expect(
      isProvenMailbox(evidence({ probe: 'rejected', probeHost: MX_HOST, catchAll: 'no' }))
    ).toBe(false)
  })

  it('is false when the host accepts every address', () => {
    expect(
      isProvenMailbox(evidence({ probe: 'accepted', probeHost: MX_HOST, catchAll: 'yes' }))
    ).toBe(false)
  })

  it('is false when the catch-all result is unknown', () => {
    expect(
      isProvenMailbox(evidence({ probe: 'accepted', probeHost: MX_HOST, catchAll: 'unknown' }))
    ).toBe(false)
  })

  it('is false when the probe succeeded but no host was recorded', () => {
    expect(
      isProvenMailbox(evidence({ probe: 'accepted', probeHost: null, catchAll: 'no' }))
    ).toBe(false)
  })

  it('is true only when the host accepted the address and rejected a random one', () => {
    expect(
      isProvenMailbox(evidence({ probe: 'accepted', probeHost: MX_HOST, catchAll: 'no' }))
    ).toBe(true)
  })
})

describe('describeMethod', () => {
  it('records pattern+mx when no probe was run', () => {
    expect(describeMethod(evidence())).toBe(EMAIL_METHOD.PATTERN_AND_MX)
  })

  it('records an unproven direct probe', () => {
    expect(
      describeMethod(evidence({ probe: 'unreachable', probeHost: MX_HOST }))
    ).toBe(EMAIL_METHOD.PATTERN_MX_DIRECT_PROBE_UNPROVEN)
  })

  it('records a proven direct probe', () => {
    expect(
      describeMethod(evidence({ probe: 'accepted', probeHost: MX_HOST, catchAll: 'no' }))
    ).toBe(EMAIL_METHOD.PATTERN_MX_DIRECT_PROBE)
  })
})

describe('scoreAddressEvidence', () => {
  it('never marks an address as verified without a direct MX probe', () => {
    // The exact failure that was reported: a catch-all answer obtained
    // through a submission relay used to be recorded as proof.
    const relayAnswer = evidence({
      probe: 'accepted',
      catchAll: 'yes',
      probeHost: null,
    })

    expect(isProvenMailbox(relayAnswer)).toBe(false)
    expect(describeMethod(relayAnswer)).not.toBe(EMAIL_METHOD.PATTERN_MX_DIRECT_PROBE)
    expect(scoreAddressEvidence(relayAnswer)).toBeLessThan(95)
  })

  it('penalises a catch-all host even when the address was accepted', () => {
    const strict = evidence({ probe: 'accepted', probeHost: MX_HOST, catchAll: 'no' })
    const catchAll = evidence({ probe: 'accepted', probeHost: MX_HOST, catchAll: 'yes' })

    expect(scoreAddressEvidence(catchAll)).toBeLessThan(scoreAddressEvidence(strict))
  })

  it('drops the score to the floor when a direct probe rejected the address', () => {
    expect(
      scoreAddressEvidence(evidence({ probe: 'rejected', probeHost: MX_HOST }))
    ).toBe(5)
  })

  it('scores a domain with no MX below one that has MX', () => {
    const withMx = scoreAddressEvidence(evidence())
    const withoutMx = scoreAddressEvidence(
      evidence({ mx: { hasMx: false, hosts: [] } })
    )

    expect(withoutMx).toBeLessThan(withMx)
  })

  it('never exceeds the cap', () => {
    expect(
      scoreAddressEvidence(evidence({ probe: 'accepted', probeHost: MX_HOST, catchAll: 'no' }))
    ).toBeLessThanOrEqual(95)
  })

  it('never scores below the floor', () => {
    expect(
      scoreAddressEvidence(
        evidence({ canonicalPattern: false, mx: { hasMx: false, hosts: [] } })
      )
    ).toBeGreaterThanOrEqual(5)
  })
})

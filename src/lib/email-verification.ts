export type ProbeStatus =
  | 'skipped'
  | 'accepted'
  | 'rejected'
  | 'inconclusive'
  | 'unreachable'

export type CatchAllState = 'skipped' | 'yes' | 'no' | 'unknown'

export interface MxLookup {
  hasMx: boolean
  hosts: string[]
}

export interface AddressEvidence {
  canonicalPattern: boolean
  mx: MxLookup
  freeMailDomain: boolean
  catchAll: CatchAllState
  probe: ProbeStatus
  probeHost: string | null
}

export const EMAIL_METHOD = {
  PATTERN_ONLY: 'pattern',
  PATTERN_AND_MX: 'pattern+mx',
  PATTERN_MX_DIRECT_PROBE: 'pattern+mx+direct-probe',
  PATTERN_MX_DIRECT_PROBE_UNPROVEN: 'pattern+mx+direct-probe-unproven',
} as const

/**
 * Turns a raw MX answer into the state the rest of the pipeline works with.
 *
 * An RFC 7505 null MX record (a single record pointing at ".") is not the
 * same as publishing no MX record at all. A null MX means the domain
 * explicitly accepts no mail, so the address is not deliverable.
 */
export function interpretMxRecords(
  records: Array<{ exchange: string; priority: number }> | null | undefined
): MxLookup {
  if (!records || records.length === 0) {
    return { hasMx: false, hosts: [] }
  }

  const usable = records.filter(
    record =>
      record.exchange &&
      record.exchange !== '.' &&
      record.exchange.trim() !== ''
  )

  if (usable.length === 0) {
    return { hasMx: false, hosts: [] }
  }

  return {
    hasMx: true,
    hosts: usable
      .slice()
      .sort((a, b) => a.priority - b.priority)
      .map(record => record.exchange)
      .slice(0, 3),
  }
}

/**
 * A mailbox is only considered proven to exist when the domain's own MX host
 * accepted the address AND rejected a deliberately random local part at that
 * same host.
 *
 * A response from a submission relay such as smtp.gmail.com can never
 * satisfy this: the relay accepts any recipient it may relay to, so its
 * answer describes the relay rather than the recipient.
 */
export function isProvenMailbox(evidence: AddressEvidence): boolean {
  return (
    evidence.probe === 'accepted' &&
    evidence.catchAll === 'no' &&
    Boolean(evidence.probeHost)
  )
}

/**
 * The method string recorded against a founder row, so the evidence behind
 * any given address can be audited later.
 */
export function describeMethod(evidence: AddressEvidence): string {
  if (evidence.probe === 'skipped') {
    return EMAIL_METHOD.PATTERN_AND_MX
  }

  return isProvenMailbox(evidence)
    ? EMAIL_METHOD.PATTERN_MX_DIRECT_PROBE
    : EMAIL_METHOD.PATTERN_MX_DIRECT_PROBE_UNPROVEN
}

export function scoreAddressEvidence(evidence: AddressEvidence): number {
  // A direct probe that rejected the address is strong evidence it does not
  // exist.
  if (evidence.probe === 'rejected') {
    return 5
  }

  let score = evidence.canonicalPattern ? 55 : 35

  if (evidence.mx.hasMx) score += 15
  if (!evidence.freeMailDomain) score += 5

  // Only a direct probe against the domain's own MX host counts. A response
  // from a submission relay says nothing about the recipient mailbox.
  if (evidence.probe === 'accepted' && evidence.probeHost) score += 20

  // A catch-all host accepts any local part, so a 250 response is not
  // evidence that the individual mailbox exists. Reflect that in the score.
  if (evidence.catchAll === 'yes') score -= 30

  return Math.max(Math.min(score, 95), 5)
}

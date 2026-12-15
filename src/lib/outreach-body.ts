export interface FounderSummary {
  fullName: string
  role: string
  startupName: string
}

export interface EmailBodies {
  text: string
  html: string
}

const AMP = String.fromCharCode(38)

const HTML_ENTITIES: Record<string, string> = {
  '&': AMP + 'amp;',
  '<': AMP + 'lt;',
  '>': AMP + 'gt;',
  '"': AMP + 'quot;',
  "'": AMP + '#39;',
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, char => HTML_ENTITIES[char])
}

export function plainTextToHtml(text: string): string {
  return escapeHtml(text).replace(/\r?\n/g, '<br>')
}

/**
 * Make sure the email ends with the sender's name.
 *
 * The language model is told to sign with the user's name, but it regularly
 * stops at "Best," and leaves the sign-off blank. A cold email with no
 * name on it is the kind of detail a founder notices immediately, so the
 * name is added here rather than left to the model.
 */
export function ensureSignOff(body: string, userName: string): string {
  const trimmed = body.trim()
  const name = userName.trim()

  if (!name) return trimmed
  if (/\b(?:best|regards|cheers|thanks|thank you|sincerely|yours|warm wishes)[,.!]?\s*$/i.test(trimmed)) {
    return `${trimmed}\n${name}`
  }
  if (trimmed.toLowerCase().endsWith(name.toLowerCase())) return trimmed

  return `${trimmed}\n\nBest,\n${name}`
}

/**
 * The body that goes to a founder.
 *
 * It is exactly what the candidate wrote. No product footer, no tracking
 * pixel, and no match reasons - the reasons describe the candidate's own
 * education, employers and location, so putting them in a cold email hands
 * a stranger a summary of the candidate's private profile.
 */
export function composeFounderBodies(body: string): EmailBodies {
  const trimmed = body.trim()

  return {
    text: trimmed,
    html: `<html><body>${plainTextToHtml(trimmed)}</body></html>`,
  }
}

/**
 * The body that goes back to the candidate as a test send.
 *
 * This one keeps the product footer and the tracking pixel so the candidate
 * can see exactly what tracking looks like before they send for real.
 */
export function composeTestBodies(
  body: string,
  founder: FounderSummary,
  matchReasons: string,
  trackingPixelHtml: string
): EmailBodies {
  const trimmed = body.trim()
  const footer = [
    '---',
    'Sent via Proofr Cold Email Tool',
    `Founder: ${founder.fullName} (${founder.role} at ${founder.startupName})`,
    `Match reasons: ${matchReasons}`,
  ].join('\n')

  return {
    text: `${trimmed}\n\n${footer}\n\n${trackingPixelHtml}`,
    html: `<html><body>${plainTextToHtml(trimmed)}<br><br>${plainTextToHtml(
      footer
    )}${trackingPixelHtml}</body></html>`,
  }
}

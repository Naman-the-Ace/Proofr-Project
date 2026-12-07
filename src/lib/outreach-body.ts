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

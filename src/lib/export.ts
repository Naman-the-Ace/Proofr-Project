import type { MatchResult, EmailDraft } from '@/types'

function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

function toCsv(headers: string[], rows: string[][]): string {
  const lines = [
    headers.map(csvEscape).join(','),
    ...rows.map(row => row.map(csvEscape).join(',')),
  ]
  // BOM so Excel opens the file as UTF-8 instead of mangling non-ASCII names.
  return '\uFEFF' + lines.join('\r\n')
}

export function exportMatchesToCSV(matches: MatchResult[]): string {
  const headers = [
    'Rank',
    'Founder Name',
    'Role',
    'Company',
    'Sector',
    'Stage',
    'Location',
    'Match Score (%)',
    'Match Reasons',
    'Founder Email',
    'Email Confidence',
    'LinkedIn',
    'Founder Education',
    'Founder Previous Companies',
    'Founder Skills',
    'Founder Interests',
    'Founder Hometown',
  ]

  const rows = matches.map(match => {
    const { founder, score, reasons, rank } = match
    const { startup } = founder

    return [
      rank.toString(),
      founder.fullName,
      founder.role,
      startup.name,
      startup.sector,
      startup.stage,
      `${startup.locationCity}, ${startup.locationState}`,
      Math.round(score * 100).toString(),
      reasons.join('; '),
      founder.verifiedEmail || founder.emailPattern || '',
      founder.emailConfidence?.toString() || '',
      founder.linkedinUrl || '',
      founder.education.join('; '),
      founder.previousCompanies.join('; '),
      founder.skills.join('; '),
      founder.interests.join('; '),
      founder.hometown || '',
    ]
  })

  return toCsv(headers, rows)
}

export function exportEmailsToCSV(emails: EmailDraft[]): string {
  const headers = [
    'Status',
    'Founder Name',
    'Role',
    'Company',
    'Sector',
    'Subject',
    'Body Preview',
    'Sent At',
    'Opened At',
    'Replied At',
    'Meeting Booked At',
    'Match Reasons',
  ]

  const rows = emails.map(email => {
    const { founder, subject, body, status, sentAt, openedAt, repliedAt, meetingBookedAt, matchReasons } = email

    return [
      status,
      founder.fullName,
      founder.role,
      founder.startup.name,
      founder.startup.sector,
      subject,
      body.substring(0, 100).replace(/\n/g, ' ') + '...',
      sentAt ? new Date(sentAt).toISOString() : '',
      openedAt ? new Date(openedAt).toISOString() : '',
      repliedAt ? new Date(repliedAt).toISOString() : '',
      meetingBookedAt ? new Date(meetingBookedAt).toISOString() : '',
      matchReasons.join('; '),
    ]
  })

  return toCsv(headers, rows)
}

export function downloadCSV(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  link.setAttribute('href', url)
  link.setAttribute('download', filename)
  link.style.visibility = 'hidden'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function exportMatchesToJSON(matches: MatchResult[]): string {
  return JSON.stringify(matches, null, 2)
}

export function exportEmailsToJSON(emails: EmailDraft[]): string {
  return JSON.stringify(emails, null, 2)
}

export function downloadJSON(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8;' })
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  link.setAttribute('href', url)
  link.setAttribute('download', filename)
  link.style.visibility = 'hidden'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function generateMatchesReport(matches: MatchResult[]): string {
  const total = matches.length
  const avgScore = matches.reduce((sum, m) => sum + m.score, 0) / total
  const sectors = [...new Set(matches.map(m => m.founder.startup.sector))]
  const locations = [...new Set(matches.map(m => m.founder.startup.locationCity))]
  const stages = [...new Set(matches.map(m => m.founder.startup.stage))]

  const reasonCounts: Record<string, number> = {}
  matches.forEach(m => {
    m.reasons.forEach(r => {
      reasonCounts[r] = (reasonCounts[r] || 0) + 1
    })
  })

  const topReasons = Object.entries(reasonCounts)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 10)

  return `
# Founder Matches Report

Generated: ${new Date().toLocaleDateString()}

## Summary
- **Total Matches**: ${total}
- **Average Match Score**: ${Math.round(avgScore * 100)}%
- **Unique Sectors**: ${sectors.length}
- **Unique Locations**: ${locations.length}
- **Startup Stages**: ${stages.length}

## Sector Distribution
${sectors.map(s => `- ${s}: ${matches.filter(m => m.founder.startup.sector === s).length}`).join('\n')}

## Location Distribution
${locations.map(l => `- ${l}: ${matches.filter(m => m.founder.startup.locationCity === l).length}`).join('\n')}

## Stage Distribution
${stages.map(s => `- ${s}: ${matches.filter(m => m.founder.startup.stage === s).length}`).join('\n')}

## Top Match Reasons
${topReasons.map(([reason, count]) => `- ${reason}: ${count} matches`).join('\n')}

## Top 10 Matches
${matches.slice(0, 10).map((m, i) => 
  `${i + 1}. ${m.founder.fullName} (${m.founder.role} at ${m.founder.startup.name}) - ${Math.round(m.score * 100)}% - ${m.reasons.slice(0, 2).join(', ')}`
).join('\n')}
`
}
import { UserProfile, Founder, Startup } from '@prisma/client'

interface MatchResult {
  founderId: string
  score: number
  reasons: string[]
  rank: number
  // 1 = shares real background with the candidate, 2 = adjacent relevance.
  tier: number
}

// A user whose profile shares nothing with anyone must still get a useful
// list, so the result set is topped up with adjacent-relevance founders.
const MIN_RESULTS = 10

const STOP_WORDS = new Set(['the', 'and', 'of', 'private', 'ltd', 'limited', 'inc', 'india'])

// A founder at an early-stage company is far more likely to reply than the
// CEO of a unicorn, because the inbox is not yet handled by an assistant.
const EARLY_STAGE_LABELS = new Set([
  'bootstrapped',
  'pre-seed',
  'preseed',
  'seed',
  'series a',
  'early stage',
  'early-stage',
])

export function isEarlyStage(stage: string | null | undefined): boolean {
  if (!stage) return false
  return EARLY_STAGE_LABELS.has(stage.trim().toLowerCase())
}

function tidy(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizeCollege(education: string[]): string[] {
  return education
    .map(e => tidy(e))
    .filter(Boolean)
    .map(e =>
      e
        .replace(/\bindian institute of technology\b/g, 'iit')
        .replace(/\bnational institute of technology\b/g, 'nit')
        // LNMIMIET is the full name of LNMIIT; treat them as one institution.
        .replace(/\blnmimiet\b/g, 'lnmiit')
        .replace(/\biit\s*[-\s]?\s*bombay\b/g, 'iit bombay')
        .replace(/\biit\s*[-\s]?\s*delhi\b/g, 'iit delhi')
        .replace(/\biit\s*[-\s]?\s*kanpur\b/g, 'iit kanpur')
        .replace(/\biit\s*[-\s]?\s*kharagpur\b/g, 'iit kharagpur')
        .replace(/\biit\s*[-\s]?\s*madras\b/g, 'iit madras')
        .replace(/\biit\s*[-\s]?\s*chennai\b/g, 'iit madras')
        .replace(/\biit\s*[-\s]?\s*roorkee\b/g, 'iit roorkee')
        .replace(/\biit\s*[-\s]?\s*guwahati\b/g, 'iit guwahati')
        .replace(/\bbits\s*[-\s]?\s*pilani\b/g, 'bits pilani')
        // Keep the campus suffix: collapsing every NIT to one token would
        // fabricate matches between unrelated campuses. A bare "NIT" still
        // matches a specific campus through the containment check below.
        .trim()
    )
    // An empty string here would match every other college.
    .filter(e => e.length > 0)
}

function normalizeCompany(companies: string[]): string[] {
  return companies
    .map(c => tidy(c))
    .filter(Boolean)
    .map(c =>
      c
        .replace(/\bprivate limited\b/g, '')
        .replace(/\bpvt\.?\s*ltd\.?\b/g, '')
        .replace(/\blimited\b/g, '')
        .replace(/\binc\.?\b/g, '')
        .replace(/\bcorporation\b/g, '')
        .replace(/\bcorp\.?\b/g, '')
        .replace(/\btechnologies\b/g, '')
        .replace(/\btech\b/g, '')
        .replace(/\bsolutions\b/g, '')
        .replace(/\bservices\b/g, '')
        .replace(/\bsystems\b/g, '')
        .replace(/\bsoftware\b/g, '')
        .replace(/\bindia\b/g, '')
        .replace(/\bindian\b/g, '')
        .replace(/\bglobal\b/g, '')
        .replace(/\bgroup\b/g, '')
        .replace(/\s+/g, ' ')
        .trim()
    )
    // "Tech" alone normalises to nothing, and includes('') matches everything.
    .filter(c => c.length > 0)
    .map(c => c.split(' ').filter(word => !STOP_WORDS.has(word)).join(' ').trim())
    .filter(c => c.length > 0)
}

function jaccardSimilarity(arr1: string[], arr2: string[]): number {
  if (arr1.length === 0 || arr2.length === 0) return 0
  const set1 = new Set(arr1.map(s => s.toLowerCase()))
  const set2 = new Set(arr2.map(s => s.toLowerCase()))
  const intersection = new Set([...set1].filter(x => set2.has(x)))
  const union = new Set([...set1, ...set2])
  return intersection.size / union.size
}

function includesEither(a: string, b: string): boolean {
  if (!a || !b) return false
  return a.includes(b) || b.includes(a)
}

// The reasons that come from a genuine shared background, as opposed to the
// adjacent-relevance reasons. An email must never claim a shared background
// that does not exist, so the email generator uses this to tell the two
// apart.
export const SHARED_BACKGROUND_REASON_PREFIXES = [
  'Same college:',
  'Worked at:',
  'Same state:',
  'From ',
  'Skills:',
  'Interests:',
]

export function isSharedBackgroundReason(reason: string): boolean {
  return SHARED_BACKGROUND_REASON_PREFIXES.some(prefix => reason.startsWith(prefix))
}

export function hasSharedBackground(reasons: string[]): boolean {
  return reasons.some(isSharedBackgroundReason)
}

export function calculateMatches(
  user: UserProfile,
  founders: (Founder & { startup: Startup })[]
): MatchResult[] {
  const results: MatchResult[] = []

  const userColleges = normalizeCollege(user.education)
  const userCompanies = normalizeCompany(user.companies)
  const userSkills = user.skills.map(s => s.toLowerCase().trim()).filter(Boolean)
  const userInterests = user.interests.map(s => s.toLowerCase().trim()).filter(Boolean)
  const userHometown = user.hometown?.toLowerCase().trim() || ''
  const userCity = userHometown.split(',')[0]?.trim() || ''
  const userState = userHometown.split(',')[1]?.trim() || ''
  const userPreferredSectors = user.preferredSectors.map(s => s.toLowerCase().trim())

  // The user's own words are the best evidence of what kind of work they
  // want, so they are used for the fallback sector fit too.
  const userProfileWords = new Set(
    [...userSkills, ...userInterests, ...userPreferredSectors]
      .flatMap(value => value.split(/[^a-z0-9+]+/))
      .map(w => w.trim())
      .filter(w => w.length > 2)
  )

  for (const founder of founders) {
    const startup = founder.startup
    const reasons: string[] = []
    const adjacentReasons: string[] = []
    let score = 0
    let adjacent = 0
    let hasRealCommonality = false

    // 1. College/University match (30%)
    const founderColleges = normalizeCollege(founder.education)
    const collegeMatch = userColleges.some(uc =>
      founderColleges.some(fc => includesEither(fc, uc))
    )
    if (collegeMatch) {
      const matched = userColleges.find(uc =>
        founderColleges.some(fc => includesEither(fc, uc))
      )
      score += 0.30
      hasRealCommonality = true
      reasons.push(`Same college: ${matched}`)
    }

    // 2. Previous Company match (25%)
    const founderCompanies = normalizeCompany(founder.previousCompanies)
    const commonCompanies = userCompanies.filter(uc =>
      founderCompanies.some(fc => includesEither(fc, uc))
    )
    if (commonCompanies.length > 0) {
      score += 0.25
      hasRealCommonality = true
      reasons.push(`Worked at: ${commonCompanies.slice(0, 2).join(', ')}`)
    }

    // 3. Location match (15% city, 8% state)
    const founderHometownRaw = founder.hometown || ''
    const founderHometown = founderHometownRaw.toLowerCase()
    const founderState = founderHometown.split(',')[1]?.trim() || ''
    const founderStateRaw = founderHometownRaw.split(',')[1]?.trim() || ''

    if (userHometown && founderHometown && userHometown === founderHometown) {
      score += 0.15
      hasRealCommonality = true
      reasons.push(`From ${founderHometownRaw}`)
    } else if (userState && founderState && userState === founderState) {
      score += 0.08
      hasRealCommonality = true
      reasons.push(`Same state: ${founderStateRaw}`)
    }

    // 4. Skills overlap (15%)
    const founderSkills = founder.skills.map(s => s.toLowerCase().trim()).filter(Boolean)
    const skillOverlap = jaccardSimilarity(userSkills, founderSkills)
    if (skillOverlap > 0) {
      score += 0.15 * skillOverlap
      hasRealCommonality = true
      const commonSkills = founder.skills.filter(fs => userSkills.includes(fs.toLowerCase()))
      if (commonSkills.length > 0) {
        reasons.push(`Skills: ${commonSkills.slice(0, 3).join(', ')}`)
      }
    }

    // 5. Interests overlap (10%)
    const founderInterests = founder.interests.map(s => s.toLowerCase().trim()).filter(Boolean)
    const interestOverlap = jaccardSimilarity(userInterests, founderInterests)
    if (interestOverlap > 0) {
      score += 0.10 * interestOverlap
      hasRealCommonality = true
      const commonInterests = founder.interests.filter(fi =>
        userInterests.includes(fi.toLowerCase())
      )
      if (commonInterests.length > 0) {
        reasons.push(`Interests: ${commonInterests.slice(0, 2).join(', ')}`)
      }
    }

    // 6. Sector match (5%)
    const sector = startup?.sector?.toLowerCase() || ''
    const sectorPreferred = sector && userPreferredSectors.includes(sector)
    if (sectorPreferred) {
      score += 0.05
      reasons.push(`Interested in ${startup.sector}`)
    }

    // ---------------------------------------------------------------------
    // Adjacent relevance. These are not shared-background signals, so they
    // never outrank a real commonality, but they keep the list useful for a
    // candidate who shares nothing with anyone yet.
    // ---------------------------------------------------------------------
    const startupCity = startup?.locationCity?.toLowerCase().trim() || ''
    const startupState = startup?.locationState?.toLowerCase().trim() || ''
    if (userCity && startupCity && (userCity === startupCity || userCity.includes(startupCity) || startupCity.includes(userCity))) {
      adjacent += 0.08
      adjacentReasons.push(`${startup.name} is based in ${startup.locationCity}`)
    } else if (userState && startupState && userState === startupState) {
      adjacent += 0.04
      adjacentReasons.push(`${startup.name} is in ${startup.locationState}`)
    }

    // Product fit: the sector, sub-sector or description overlapping the
    // words the candidate actually used.
    const sectorWords = [
      startup?.sector,
      startup?.subSector,
      ...(startup?.tags || []),
    ]
      .filter(Boolean)
      .flatMap(value => String(value).toLowerCase().split(/[^a-z0-9+]+/))
      .map(w => w.trim())
      .filter(w => w.length > 2)

    const overlapWords = sectorWords.filter(word => userProfileWords.has(word))
    if (overlapWords.length > 0 && !sectorPreferred) {
      adjacent += 0.06
      adjacentReasons.push(
        `Works in ${startup.sector}, which overlaps what you have listed`
      )
    }

    // An early-stage founder is far more likely to reply than the CEO of a
    // unicorn, which matters more than a marginal score difference.
    if (isEarlyStage(startup?.stage)) {
      adjacent += 0.05
      adjacentReasons.push(`${startup.stage} company — the founder usually replies faster`)
    }

    if (score > 0 || adjacent > 0) {
      const combined = score + adjacent * 0.5
      const allReasons = [...reasons, ...adjacentReasons]
      results.push({
        founderId: founder.id,
        score: Math.min(1, Math.round(combined * 100) / 100),
        reasons:
          allReasons.length > 0
            ? allReasons
            : hasRealCommonality
              ? ['Shared background']
              : ['Adjacent relevance'],
        rank: 0,
        tier: hasRealCommonality ? 1 : 2,
      })
    } else {
      // Nobody is ever dropped outright. A founder with no shared background
      // and no situational overlap still gets a floor score so the candidate
      // is never handed an empty list, and the reason states plainly that
      // this is a company-level suggestion rather than a shared connection.
      results.push({
        founderId: founder.id,
        score: 0.01,
        reasons: [
          startup?.name
            ? `Founder at ${startup.name}, a ${startup.stage?.toLowerCase() || 'early'} company in ${startup.sector}`
            : 'Founder in the directory',
        ],
        rank: 0,
        tier: 2,
      })
    }
  }

  // Shared background always comes first. Within a tier the score decides,
  // and the tie is broken by a deterministic secondary key so the order never
  // depends on the order the rows came back from the database.
  const startupById = new Map(founders.map(f => [f.id, f.startup]))
  results.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier

    if (b.score !== a.score) return b.score - a.score

    const startupA = startupById.get(a.founderId)
    const startupB = startupById.get(b.founderId)
    const fundingA = startupA?.fundingTotalUsd ?? 0n
    const fundingB = startupB?.fundingTotalUsd ?? 0n
    if (fundingA !== fundingB) return fundingA < fundingB ? 1 : -1

    return (startupA?.name || '').localeCompare(startupB?.name || '')
  })

  // Never hand back an empty list. A candidate with no shared background at
  // all still gets the most relevant adjacent founders.
  const strong = results.filter(r => r.tier === 1)
  const adjacentOnly = results.filter(r => r.tier === 2)

  // A candidate with real shared background keeps exactly those matches. One
  // with fewer than MIN_RESULTS gets topped up with adjacent founders so the
  // list is never a lonely row.
  const targetCount = strong.length >= MIN_RESULTS ? strong.length : MIN_RESULTS

  const selected = [...strong, ...adjacentOnly].slice(0, targetCount)

  selected.forEach((r, i) => {
    r.rank = i + 1
  })

  return selected
}

export function getTopMatches(matches: MatchResult[], limit: number = 20): MatchResult[] {
  return matches.slice(0, limit)
}

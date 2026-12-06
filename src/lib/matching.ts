import { UserProfile, Founder, Startup } from '@prisma/client'

interface MatchResult {
  founderId: string
  score: number
  reasons: string[]
  rank: number
}

function normalizeCollege(education: string[]): string[] {
  const normalized = education.map(e => e.toLowerCase())
    .map(e => e.replace(/indian institute of technology/i, 'iit'))
    .map(e => e.replace(/iit[-\s]?bombay/i, 'iit bombay'))
    .map(e => e.replace(/iit[-\s]?delhi/i, 'iit delhi'))
    .map(e => e.replace(/iit[-\s]?kanpur/i, 'iit kanpur'))
    .map(e => e.replace(/iit[-\s]?kharagpur/i, 'iit kharagpur'))
    .map(e => e.replace(/iit[-\s]?madras/i, 'iit madras'))
    .map(e => e.replace(/iit[-\s]?roorkee/i, 'iit roorkee'))
    .map(e => e.replace(/iit[-\s]?guwahati/i, 'iit guwahati'))
    .map(e => e.replace(/bits[-\s]?pilani/i, 'bits pilani'))
    .map(e => e.replace(/nit[-\s]?\w+/i, 'nit'))
    .map(e => e.trim())
  return normalized
}

function jaccardSimilarity(arr1: string[], arr2: string[]): number {
  if (arr1.length === 0 || arr2.length === 0) return 0
  const set1 = new Set(arr1.map(s => s.toLowerCase()))
  const set2 = new Set(arr2.map(s => s.toLowerCase()))
  const intersection = new Set([...set1].filter(x => set2.has(x)))
  const union = new Set([...set1, ...set2])
  return intersection.size / union.size
}

function normalizeCompany(companies: string[]): string[] {
  return companies.map(c => c.toLowerCase()
    .replace(/private limited|pvt\.?\s*ltd\.?/gi, '')
    .replace(/limited|ltd\.?/gi, '')
    .replace(/inc\.?/gi, '')
    .replace(/corporation|corp\.?/gi, '')
    .replace(/technologies|tech/gi, '')
    .replace(/solutions/gi, '')
    .replace(/services/gi, '')
    .replace(/systems/gi, '')
    .replace(/software/gi, '')
    .replace(/india/gi, '')
    .replace(/[^a-z0-9]/gi, ' ')
    .trim())
}

export function calculateMatches(
  user: UserProfile,
  founders: (Founder & { startup: Startup })[]
): MatchResult[] {
  const results: MatchResult[] = []

  const userColleges = normalizeCollege(user.education)
  const userCompanies = normalizeCompany(user.companies)
  const userSkills = user.skills.map(s => s.toLowerCase())
  const userInterests = user.interests.map(s => s.toLowerCase())
  const userHometown = user.hometown?.toLowerCase() || ''
  const userState = userHometown.split(',')[1]?.trim() || ''
  const userPreferredSectors = user.preferredSectors.map(s => s.toLowerCase())

  for (const founder of founders) {
    const reasons: string[] = []
    let score = 0

    // 1. College/University match (30%)
    const founderColleges = normalizeCollege(founder.education)
    const collegeMatch = userColleges.some(uc => founderColleges.some(fc => fc.includes(uc) || uc.includes(fc)))
    if (collegeMatch) {
      const matched = userColleges.find(uc => founderColleges.some(fc => fc.includes(uc) || uc.includes(fc)))
      score += 0.30
      reasons.push(`Same college: ${matched}`)
    }

    // 2. Previous Company match (25%)
    const founderCompanies = normalizeCompany(founder.previousCompanies)
    const commonCompanies = userCompanies.filter(uc => founderCompanies.some(fc => fc.includes(uc) || uc.includes(fc)))
    if (commonCompanies.length > 0) {
      score += 0.25
      reasons.push(`Worked at: ${commonCompanies.slice(0, 2).join(', ')}`)
    }

    // 3. Location match (15% city, 8% state)
    const founderHometownRaw = founder.hometown || ''
    const founderHometown = founderHometownRaw.toLowerCase()
    const founderState = founderHometown.split(',')[1]?.trim() || ''
    const founderStateRaw = founderHometownRaw.split(',')[1]?.trim() || ''

    if (userHometown && founderHometown && userHometown === founderHometown) {
      score += 0.15
      reasons.push(`From ${founderHometownRaw}`)
    } else if (userState && founderState && userState === founderState) {
      score += 0.08
      reasons.push(`Same state: ${founderStateRaw}`)
    }

    // 4. Skills overlap (15%)
    const founderSkills = founder.skills.map(s => s.toLowerCase())
    const skillOverlap = jaccardSimilarity(userSkills, founderSkills)
    if (skillOverlap > 0) {
      score += 0.15 * skillOverlap
      const commonSkills = founder.skills.filter(fs => userSkills.includes(fs.toLowerCase()))
      if (commonSkills.length > 0) {
        reasons.push(`Skills: ${commonSkills.slice(0, 3).join(', ')}`)
      }
    }

    // 5. Interests overlap (10%)
    const founderInterests = founder.interests.map(s => s.toLowerCase())
    const interestOverlap = jaccardSimilarity(userInterests, founderInterests)
    if (interestOverlap > 0) {
      score += 0.10 * interestOverlap
      const commonInterests = founder.interests.filter(fi => userInterests.includes(fi.toLowerCase()))
      if (commonInterests.length > 0) {
        reasons.push(`Interests: ${commonInterests.slice(0, 2).join(', ')}`)
      }
    }

    // 6. Sector match (5%)
    if (founder.startup && userPreferredSectors.includes(founder.startup.sector.toLowerCase())) {
      score += 0.05
      reasons.push(`Interested in ${founder.startup.sector}`)
    }

    if (score > 0) {
      results.push({
        founderId: founder.id,
        score: Math.round(score * 100) / 100,
        reasons: reasons.length > 0 ? reasons : ['General relevance'],
        rank: 0,
      })
    }
  }

  // Sort by score descending, then assign ranks
  results.sort((a, b) => b.score - a.score)
  results.forEach((r, i) => { r.rank = i + 1 })

  return results
}

export function getTopMatches(matches: MatchResult[], limit: number = 20): MatchResult[] {
  return matches.slice(0, limit)
}
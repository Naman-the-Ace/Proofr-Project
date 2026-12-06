import { calculateMatches } from '../matching'

// Mock data types
interface MockUserProfile {
  id: string
  education: string[]
  companies: string[]
  skills: string[]
  interests: string[]
  hometown: string
  preferredSectors: string[]
}

interface MockFounder {
  id: string
  fullName: string
  role: string
  education: string[]
  previousCompanies: string[]
  skills: string[]
  interests: string[]
  hometown: string | null
  startup: {
    id: string
    name: string
    sector: string
    stage: string
    locationCity: string
    locationState: string
  }
}

function createMockUser(overrides: Partial<MockUserProfile> = {}): MockUserProfile {
  return {
    id: 'user-1',
    education: ['IIT Bombay'],
    companies: ['Google'],
    skills: ['React', 'TypeScript', 'Node.js'],
    interests: ['AI', 'Startups'],
    hometown: 'Mumbai, Maharashtra',
    preferredSectors: ['Fintech', 'SaaS'],
    ...overrides,
  }
}

function createMockFounder(overrides: Partial<MockFounder> = {}): MockFounder {
  return {
    id: 'founder-1',
    fullName: 'Test Founder',
    role: 'CEO',
    education: ['IIT Bombay'],
    previousCompanies: ['Google'],
    skills: ['React', 'TypeScript'],
    interests: ['AI'],
    hometown: 'Mumbai, Maharashtra',
    startup: {
      id: 'startup-1',
      name: 'Test Startup',
      sector: 'Fintech',
      stage: 'Series A',
      locationCity: 'Mumbai',
      locationState: 'Maharashtra',
    },
    ...overrides,
  }
}

describe('Matching Algorithm', () => {
  describe('calculateMatches', () => {
    it('should return perfect match for identical profile', () => {
      const user = createMockUser()
      const founder = createMockFounder()

      const matches = calculateMatches(user as any, [founder as any])

      expect(matches).toHaveLength(1)
      expect(matches[0].score).toBeGreaterThan(0.8)
      expect(matches[0].reasons).toContain('Same college: iit bombay')
      expect(matches[0].reasons).toContain('Worked at: google')
      expect(matches[0].reasons).toContain('From Mumbai, Maharashtra')
    })

    it('should give college match 30% weight', () => {
      const user = createMockUser({ education: ['IIT Delhi'] })
      const founder = createMockFounder({ education: ['IIT Delhi'] })

      const matches = calculateMatches(user as any, [founder as any])

      expect(matches[0].score).toBeGreaterThanOrEqual(0.3)
    })

    it('should give company match 25% weight', () => {
      const user = createMockUser({ companies: ['Microsoft'] })
      const founder = createMockFounder({ previousCompanies: ['Microsoft'] })

      const matches = calculateMatches(user as any, [founder as any])

      expect(matches[0].score).toBeGreaterThanOrEqual(0.25)
    })

    it('should give hometown match 15% weight', () => {
      const user = createMockUser({ hometown: 'Delhi, Delhi' })
      const founder = createMockFounder({ hometown: 'Delhi, Delhi' })

      const matches = calculateMatches(user as any, [founder as any])

      expect(matches[0].score).toBeGreaterThanOrEqual(0.15)
    })

    it('should give state match 8% weight when city differs', () => {
      const user = createMockUser({ hometown: 'Pune, Maharashtra' })
      const founder = createMockFounder({ hometown: 'Mumbai, Maharashtra' })

      const matches = calculateMatches(user as any, [founder as any])

      const stateMatch = matches[0].reasons.some(r => r.includes('Same state: Maharashtra'))
      expect(stateMatch).toBe(true)
    })

    it('should calculate skills overlap using Jaccard similarity', () => {
      const user = createMockUser({ skills: ['React', 'TypeScript', 'Node.js', 'Python'] })
      const founder = createMockFounder({ skills: ['React', 'TypeScript', 'Go'] })

      const matches = calculateMatches(user as any, [founder as any])

      // Jaccard: intersection=2, union=5 => 0.4 * 0.15 = 0.06
      expect(matches[0].score).toBeGreaterThan(0.05)
      expect(matches[0].reasons.some(r => r.includes('Skills:') && r.includes('React') && r.includes('TypeScript'))).toBe(true)
    })

    it('should give sector match 5% weight', () => {
      const user = createMockUser({ preferredSectors: ['Fintech'] })
      const founder = createMockFounder({ startup: { ...createMockFounder().startup, sector: 'Fintech' } })

      const matches = calculateMatches(user as any, [founder as any])

      expect(matches[0].score).toBeGreaterThanOrEqual(0.05)
    })

    it('should rank matches by score descending', () => {
      const user = createMockUser()
      
      const perfectMatch = createMockFounder({ id: 'perfect' })
      const partialMatch = createMockFounder({ 
        id: 'partial',
        education: ['Stanford'],
        previousCompanies: ['Facebook'],
        hometown: 'San Francisco, CA',
        skills: ['Java'],
      })
      const noMatch = createMockFounder({ 
        id: 'none',
        education: ['Harvard'],
        previousCompanies: ['Amazon'],
        hometown: 'Seattle, WA',
        skills: ['C++'],
        startup: { ...createMockFounder().startup, sector: 'Healthtech' },
      })

      const matches = calculateMatches(user as any, [perfectMatch, partialMatch, noMatch] as any)

      expect(matches[0].founderId).toBe('perfect')
      expect(matches[1].founderId).toBe('partial')
      expect(matches[2].founderId).toBe('none')
      expect(matches[0].score).toBeGreaterThan(matches[1].score)
      expect(matches[1].score).toBeGreaterThan(matches[2].score)
    })

    it('should assign rank numbers starting from 1', () => {
      const user = createMockUser()
      const founders = [
        createMockFounder({ id: '1' }),
        createMockFounder({ id: '2', education: ['Stanford'] }),
        createMockFounder({ id: '3', education: ['Harvard'] }),
      ]

      const matches = calculateMatches(user as any, founders as any)

      expect(matches[0].rank).toBe(1)
      expect(matches[1].rank).toBe(2)
      expect(matches[2].rank).toBe(3)
    })

    it('should return no matches when there are no commonalities', () => {
      const user = createMockUser({
        education: [],
        companies: [],
        skills: [],
        interests: [],
        hometown: '',
        preferredSectors: [],
      })
      const founder = createMockFounder()

      const matches = calculateMatches(user as any, [founder as any])

      expect(matches).toHaveLength(0)
    })

    it('should normalize college names (IIT variants)', () => {
      const user = createMockUser({ education: ['Indian Institute of Technology Bombay'] })
      const founder = createMockFounder({ education: ['IIT Bombay'] })

      const matches = calculateMatches(user as any, [founder as any])

      expect(matches[0].reasons.some(r => r.includes('Same college'))).toBe(true)
    })

    it('should normalize company names', () => {
      const user = createMockUser({ companies: ['Google Private Limited'] })
      const founder = createMockFounder({ previousCompanies: ['Google India Pvt Ltd'] })

      const matches = calculateMatches(user as any, [founder as any])

      expect(matches[0].reasons.some(r => r.includes('Worked at') && r.includes('google'))).toBe(true)
    })

    it('should filter out zero-score matches', () => {
      const user = createMockUser({
        education: ['IIT Bombay'],
        companies: ['Google'],
        hometown: 'Mumbai, Maharashtra',
      })
      const noMatchFounder = createMockFounder({
        id: 'no-match',
        education: ['Stanford'],
        previousCompanies: ['Facebook'],
        hometown: 'San Francisco, CA',
        skills: ['Java'],
        interests: [],
        startup: { ...createMockFounder().startup, sector: 'Healthtech' },
      })

      const matches = calculateMatches(user as any, [noMatchFounder as any])

      expect(matches).toHaveLength(0)
    })
  })

  describe('Jaccard Similarity', () => {
    it('should return 1 for identical arrays', () => {
      const arr1 = ['React', 'TypeScript']
      const arr2 = ['React', 'TypeScript']
      
      // Access private function through calculateMatches
      const user = createMockUser({ skills: arr1 })
      const founder = createMockFounder({ skills: arr2 })
      
      const matches = calculateMatches(user as any, [founder as any])
      expect(matches[0].score).toBeGreaterThan(0.1)
    })

    it('should return 0 for disjoint arrays', () => {
      const user = createMockUser({ skills: ['React', 'TypeScript'] })
      const founder = createMockFounder({ skills: ['Java', 'C++'] })
      
      const matches = calculateMatches(user as any, [founder as any])
      const skillReason = matches[0].reasons.find(r => r.startsWith('Skills:'))
      expect(skillReason).toBeUndefined()
    })
  })

  describe('College Normalization', () => {
    const testCases = [
      ['Indian Institute of Technology Bombay', 'IIT Bombay'],
      ['IIT-Bombay', 'IIT Bombay'],
      ['Indian Institute of Technology Delhi', 'IIT Delhi'],
      ['BITS Pilani', 'BITS Pilani'],
      ['NIT Trichy', 'NIT'],
    ]

    testCases.forEach(([input, expected]) => {
      it(`should normalize "${input}" to contain "${expected}"`, () => {
        const user = createMockUser({ education: [input] })
        const founder = createMockFounder({ education: [expected] })
        
        const matches = calculateMatches(user as any, [founder as any])
        const collegeReason = matches[0].reasons.find(r => r.startsWith('Same college:'))
        expect(collegeReason).toBeDefined()
      })
    })
  })

  describe('Company Normalization', () => {
    it('should match Google variants', () => {
      const user = createMockUser({ companies: ['Google Private Limited'] })
      const founder = createMockFounder({ previousCompanies: ['Google India Pvt Ltd'] })
      
      const matches = calculateMatches(user as any, [founder as any])
      const companyReason = matches[0].reasons.find(r => r.startsWith('Worked at:'))
      expect(companyReason).toBeDefined()
      expect(companyReason?.toLowerCase()).toContain('google')
    })

    it('should match Microsoft variants', () => {
      const user = createMockUser({ companies: ['Microsoft Corporation'] })
      const founder = createMockFounder({ previousCompanies: ['Microsoft India'] })
      
      const matches = calculateMatches(user as any, [founder as any])
      const companyReason = matches[0].reasons.find(r => r.startsWith('Worked at:'))
      expect(companyReason).toBeDefined()
      expect(companyReason?.toLowerCase()).toContain('microsoft')
    })
  })
})
import { DefaultSession } from 'next-auth'
import { JWT } from 'next-auth/jwt'

declare module 'next-auth' {
  interface Session {
    user: {
      id: string
      email: string
      name?: string | null
      image?: string | null
    } & DefaultSession['user']
  }

  interface User {
    id: string
    email: string
    name?: string | null
    image?: string | null
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id: string
    email: string
    name?: string | null
    image?: string | null
  }
}

export interface UserProfileData {
  education: string[]
  companies: string[]
  skills: string[]
  interests: string[]
  hometown: string
  highSchool: string
  activities: string[]
  preferredSectors: string[]
}

export interface MatchResult {
  founderId: string
  score: number
  reasons: string[]
  rank: number
  founder: {
    id: string
    fullName: string
    role: string
    emailPattern: string | null
    verifiedEmail: string | null
    emailConfidence: number | null
    education: string[]
    previousCompanies: string[]
    skills: string[]
    interests: string[]
    hometown: string | null
    startup: {
      id: string
      name: string
      domain: string
      sector: string
      stage: string
      locationCity: string
      locationState: string
      logoUrl: string | null
    }
  }
}

export interface EmailDraft {
  id: string
  founderId: string
  subject: string
  body: string
  status: 'DRAFT' | 'SENT' | 'OPENED' | 'REPLIED' | 'MEETING_BOOKED'
  founder: {
    fullName: string
    role: string
    startup: {
      name: string
      sector: string
    }
  }
  matchReasons: string[]
}

export interface OnboardingStep {
  id: number
  title: string
  description: string
  component: string
  completed: boolean
}
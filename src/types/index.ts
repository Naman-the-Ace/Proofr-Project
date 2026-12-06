import { DefaultSession } from 'next-auth'

declare module 'next-auth' {
  interface Session {
    user: {
      id: string
      email: string
      name?: string | null
      image?: string | null
    } & DefaultSession['user']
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
    linkedinUrl: string | null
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
  sentAt: string | null
  openedAt: string | null
  repliedAt: string | null
  meetingBookedAt: string | null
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
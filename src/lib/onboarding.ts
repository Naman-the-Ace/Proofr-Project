import { FileText, User, Target, Mail, type LucideIcon } from 'lucide-react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type ExtractedFacts = {
  education: string[]
  companies: string[]
  skills: string[]
  interests: string[]
  hometown: string
  highSchool: string
  activities: string[]
}

export type AdditionalDetails = {
  hometown: string
  highSchool: string
  activities: string[]
  interests: string[]
  preferredSectors: string[]
}

export interface OnboardingState {
  step: number
  resumeText: string
  extractedFacts: ExtractedFacts | null
  additionalDetails: AdditionalDetails | null
  completedSteps: number[]
  setStep: (step: number) => void
  setResumeText: (text: string) => void
  setExtractedFacts: (facts: ExtractedFacts) => void
  setAdditionalDetails: (details: AdditionalDetails) => void
  markStepComplete: (step: number) => void
  reset: () => void
}

const initialState = {
  step: 1,
  resumeText: '',
  extractedFacts: null,
  additionalDetails: null,
  completedSteps: [],
}

export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set) => ({
      ...initialState,
      setStep: (step) => set({ step }),
      setResumeText: (resumeText) => set({ resumeText }),
      setExtractedFacts: (extractedFacts) => set({ extractedFacts }),
      setAdditionalDetails: (additionalDetails) => set({ additionalDetails }),
      markStepComplete: (step) =>
        set((state) => ({
          completedSteps: [...new Set([...state.completedSteps, step])],
        })),
      reset: () => set(initialState),
    }),
    {
      name: 'onboarding-storage',
      partialize: (state) => ({
        step: state.step,
        resumeText: state.resumeText,
        extractedFacts: state.extractedFacts,
        additionalDetails: state.additionalDetails,
        completedSteps: state.completedSteps,
      }),
    }
  )
)

export function getOnboardingProgress(completedSteps: number[]): number {
  const totalSteps = 4
  return Math.round((completedSteps.length / totalSteps) * 100)
}

export interface OnboardingStep {
  id: number
  title: string
  href: string
  description: string
  icon: LucideIcon
}

export const ONBOARDING_STEPS: OnboardingStep[] = [
  { id: 1, title: 'Upload Resume', href: '/dashboard/onboarding/upload', description: 'Upload your CV for AI fact extraction', icon: FileText },
  { id: 2, title: 'Review Facts', href: '/dashboard/onboarding/extract', description: 'Review and confirm extracted information', icon: User },
  { id: 3, title: 'Add Details', href: '/dashboard/onboarding/details', description: 'Add hometown, activities, and preferences', icon: Target },
  { id: 4, title: 'Find Founders', href: '/dashboard/matches', description: 'Get matched with relevant startup founders', icon: Mail },
]
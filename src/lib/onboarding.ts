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
  education: string[]
  companies: string[]
  skills: string[]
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
  hasHydrated: boolean
  setStep: (step: number) => void
  setResumeText: (text: string) => void
  setExtractedFacts: (facts: ExtractedFacts) => void
  setAdditionalDetails: (details: AdditionalDetails) => void
  markStepComplete: (step: number) => void
  setHasHydrated: (hydrated: boolean) => void
  reset: () => void
}

const initialState = {
  step: 1,
  resumeText: '',
  extractedFacts: null,
  additionalDetails: null,
  completedSteps: [],
  hasHydrated: false,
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
      setHasHydrated: (hasHydrated) => set({ hasHydrated }),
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
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true)
      },
    }
  )
)

export const ONBOARDING_FORM_STEPS = 3

export function getOnboardingProgress(completedSteps: number[]): number {
  // The fourth step is the outcome (the matches list), not a form to fill in,
  // so completing the three form steps is 100%.
  const completed = completedSteps.filter(step => step <= ONBOARDING_FORM_STEPS).length
  return Math.min(100, Math.round((completed / ONBOARDING_FORM_STEPS) * 100))
}

export interface OnboardingStep {
  id: number
  title: string
  href: string
  description: string
  icon: LucideIcon
}

export const ONBOARDING_STEPS: OnboardingStep[] = [
  { id: 1, title: 'Upload Resume', href: '/onboarding/upload', description: 'Upload your CV for AI fact extraction', icon: FileText },
  { id: 2, title: 'Review Facts', href: '/onboarding/extract', description: 'Review and confirm extracted information', icon: User },
  { id: 3, title: 'Add Details', href: '/onboarding/details', description: 'Add hometown, activities, and preferences', icon: Target },
  { id: 4, title: 'Find Founders', href: '/matches', description: 'Get matched with relevant startup founders', icon: Mail },
]
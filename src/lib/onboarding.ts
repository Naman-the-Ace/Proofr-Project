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
  name?: string | null
  step: number
  resumeText: string
  extractedFacts: ExtractedFacts | null
  additionalDetails: AdditionalDetails | null
  completedSteps: number[]
  hasHydrated: boolean
  setStep: (step: number) => void
  setResumeText: (resumeText: string) => void
  setExtractedFacts: (facts: ExtractedFacts) => void
  setAdditionalDetails: (details: AdditionalDetails) => void
  markStepComplete: (step: number) => void
  setHasHydrated: (hasHydrated: boolean) => void
  reset: () => void
  restoreFromServer: () => Promise<void>
}

const initialState = {
  step: 1,
  resumeText: '',
  extractedFacts: null,
  additionalDetails: null,
  completedSteps: [],
  hasHydrated: false,
}

/*
 * localStorage privacy.
 *
 * Resumes contain personal information, so resumeText, extractedFacts and
 * additionalDetails are never written to localStorage. They live server-side
 * in the UserProfile record (see app/api/upload and app/api/onboarding).
 * localStorage keeps only non-sensitive progress: the current step, which
 * steps are complete, and hydration state. A candidate can refresh and resume
 * because restoreFromServer() re-hydrates facts from GET /api/profile.
 */
const persistibleState = (state: OnboardingState) => ({
  step: state.step,
  completedSteps: state.completedSteps,
  hasHydrated: state.hasHydrated,
})

/*
 * Remove sensitive resume information that an older version of the app wrote
 * to localStorage. Runs once on the client after hydration.
 */
function scrubLegacyResumeData(): void {
  if (typeof window === 'undefined' || !window.localStorage) return
  try {
    const raw = window.localStorage.getItem('onboarding-storage')
    if (!raw) return
    const parsed = JSON.parse(raw)
    if (
      parsed &&
      typeof parsed === 'object' &&
      (parsed.resumeText || parsed.extractedFacts || parsed.additionalDetails)
    ) {
      delete parsed.resumeText
      delete parsed.extractedFacts
      delete parsed.additionalDetails
      window.localStorage.setItem('onboarding-storage', JSON.stringify(parsed))
    }
  } catch {
    // Best-effort cleanup; never breaks onboarding.
  }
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
      restoreFromServer: async () => {
        try {
          const response = await fetch('/api/profile', { cache: 'no-store' })
          if (!response.ok) return
          const payload = (await response.json()) as {
            name?: string | null
            facts?: {
              education?: string[]
              companies?: string[]
              skills?: string[]
              interests?: string[]
              hometown?: string
              highSchool?: string
              activities?: string[]
              preferredSectors?: string[]
            }
          }
          const facts = payload.facts || {}
          const restored: ExtractedFacts = {
            education: facts.education ?? [],
            companies: facts.companies ?? [],
            skills: facts.skills ?? [],
            interests: facts.interests ?? [],
            hometown: facts.hometown ?? '',
            highSchool: facts.highSchool ?? '',
            activities: facts.activities ?? [],
          }
          set({
            name: payload.name ?? null,
            extractedFacts: restored,
          })
        } catch {
          // Restore is best-effort; starting fresh is always safe.
        }
      },
    }),
    {
      name: 'onboarding-storage',
      partialize: persistibleState,
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true)
        scrubLegacyResumeData()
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
import '@testing-library/jest-dom'

// Mock next-auth
jest.mock('next-auth/react', () => ({
  useSession: jest.fn(() => ({
    data: null,
    status: 'unauthenticated',
  })),
  signIn: jest.fn(),
  signOut: jest.fn(),
}))

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: jest.fn(() => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
  })),
  usePathname: jest.fn(() => '/'),
  useSearchParams: jest.fn(() => new URLSearchParams()),
}))

// Mock Prisma
jest.mock('@/lib/prisma', () => ({
  prisma: {
    userProfile: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
    founder: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    startup: {
      findMany: jest.fn(),
      upsert: jest.fn(),
    },
    match: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      createMany: jest.fn(),
    },
    outreachEmail: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      upsert: jest.fn(),
      update: jest.fn(),
    },
  },
}))

// Mock Groq
jest.mock('@/lib/groq', () => ({
  extractFactsFromResume: jest.fn(),
  generateColdEmail: jest.fn(),
  groq: {},
}))

// Mock email
jest.mock('@/lib/email', () => ({
  ...jest.requireActual('@/lib/email'),
  sendTestEmail: jest.fn(),
  verifyEmailConfig: jest.fn(),
}))

// Mock tracking
jest.mock('@/lib/tracking', () => ({
  generateTrackingPixelUrl: jest.fn(),
  generateTrackingPixelHtml: jest.fn(),
  recordEmailOpen: jest.fn(),
  addTrackingToEmailBody: jest.fn(),
  addTrackingToEmailHtml: jest.fn(),
}))

// Mock onboarding store
jest.mock('@/lib/onboarding', () => ({
  useOnboardingStore: jest.fn(() => ({
    step: 1,
    completedSteps: [],
    hasHydrated: true,
    setStep: jest.fn(),
    setResumeText: jest.fn(),
    setExtractedFacts: jest.fn(),
    setAdditionalDetails: jest.fn(),
    markStepComplete: jest.fn(),
    setHasHydrated: jest.fn(),
    reset: jest.fn(),
  })),
  getOnboardingProgress: jest.fn(() => 0),
  ONBOARDING_FORM_STEPS: 3,
  ONBOARDING_STEPS: [
    { id: 1, title: 'Upload Resume', href: '/dashboard/onboarding/upload', description: '' },
    { id: 2, title: 'Review Facts', href: '/dashboard/onboarding/extract', description: '' },
    { id: 3, title: 'Add Details', href: '/dashboard/onboarding/details', description: '' },
    { id: 4, title: 'Find Founders', href: '/dashboard/matches', description: '' },
  ],
}))

// Global test utilities
global.ResizeObserver = jest.fn().mockImplementation(() => ({
  observe: jest.fn(),
  unobserve: jest.fn(),
  disconnect: jest.fn(),
}))

// Suppress console.error in tests unless explicitly testing errors
const originalError = console.error
beforeAll(() => {
  console.error = (...args) => {
    if (
      typeof args[0] === 'string' &&
      args[0].includes('Warning: ReactDOM.render is no longer supported')
    ) {
      return
    }
    originalError.call(console, ...args)
  }
})

afterAll(() => {
  console.error = originalError
})
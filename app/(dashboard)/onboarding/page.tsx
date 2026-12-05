'use client'

import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Check, ChevronRight, FileText, User, Target, Mail, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useOnboardingStore, ONBOARDING_STEPS, getOnboardingProgress } from '@/lib/onboarding'

export default function OnboardingPage() {
  const router = useRouter()
  const { data: session } = useSession()
  const { step, completedSteps, setStep, markStepComplete } = useOnboardingStore()

  if (!session) return null

  const progress = getOnboardingProgress(completedSteps)
  const currentStepIndex = step - 1

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-8">
        <div className="flex items-center justify-between mb-2">
          <h1 className="text-3xl font-bold tracking-tight">Complete Your Profile</h1>
          <Badge variant="secondary">{progress}% Complete</Badge>
        </div>
        <Progress value={progress} className="h-2 mb-4" />
        <p className="text-muted-foreground">Step {step} of 4</p>
      </div>

      {/* Progress Indicator */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          {ONBOARDING_STEPS.map((stepItem, index) => (
            <div key={stepItem.id} className="flex flex-col items-center flex-1 relative">
              <div className={cn(
                'w-10 h-10 rounded-full flex items-center justify-center text-sm font-medium transition-all',
                index < currentStepIndex ? 'bg-primary text-primary-foreground' :
                index === currentStepIndex ? 'bg-primary/20 text-primary ring-2 ring-primary' :
                'bg-muted text-muted-foreground'
              )}>
                {index < currentStepIndex ? <Check className="h-5 w-5" /> : stepItem.id}
              </div>
              <span className={cn('mt-2 text-xs text-center', 
                index < currentStepIndex ? 'text-primary font-medium' :
                index === currentStepIndex ? 'text-primary font-medium' : 'text-muted-foreground'
              )}>
                {stepItem.title}
              </span>
              {index < ONBOARDING_STEPS.length - 1 && (
                <div className="absolute top-5 left-[calc(50%+20px)] right-[calc(50%+20px)] h-1 bg-muted" />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Steps */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {ONBOARDING_STEPS.map((stepItem, index) => {
          const isCompleted = index < currentStepIndex
          const isCurrent = index === currentStepIndex
          const isLocked = index > currentStepIndex

          return (
            <Card 
              key={stepItem.id} 
              className={cn('relative overflow-hidden transition-all', 
                isCurrent && 'ring-2 ring-primary shadow-lg',
                isCompleted && 'bg-green-50 border-green-200'
              )}
            >
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className={cn(
                    'w-12 h-12 rounded-lg flex items-center justify-center',
                    isCompleted ? 'bg-green-100' :
                    isCurrent ? 'bg-primary/10' : 'bg-muted/50'
                  )}>
                    {isCompleted ? (
                      <Check className="h-6 w-6 text-green-600" />
                    ) : (
                      <stepItem.icon className={cn('h-6 w-6', 
                        isCurrent ? 'text-primary' : 'text-muted-foreground'
                      )} />
                    )}
                  </div>
                  <div>
                    <CardTitle className="text-lg">{stepItem.title}</CardTitle>
                    <CardDescription className="text-sm">{stepItem.description}</CardDescription>
                  </div>
                </div>
                {isCompleted && (
                  <div className="absolute top-4 right-4 bg-green-100 text-green-700 text-xs px-2 py-1 rounded-full">
                    Completed
                  </div>
                )}
                {isCurrent && (
                  <div className="absolute top-4 right-4 bg-primary/10 text-primary text-xs px-2 py-1 rounded-full">
                    Current
                  </div>
                )}
              </CardHeader>
              <CardContent>
                <Link href={stepItem.href}>
                  <Button 
                    className="w-full" 
                    variant={isCurrent ? 'default' : isCompleted ? 'secondary' : 'outline'} 
                    disabled={isLocked}
                  >
                    {isCompleted ? (
                      <>
                        <Check className="mr-2 h-4 w-4" />
                        Completed
                      </>
                    ) : isCurrent ? (
                      <>
                        Continue
                        <ChevronRight className="ml-2 h-4 w-4" />
                      </>
                    ) : (
                      'Locked'
                    )}
                  </Button>
                </Link>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <div className="mt-8 p-4 bg-muted/50 rounded-lg">
        <h3 className="font-medium mb-2">What happens after onboarding?</h3>
        <ul className="text-sm text-muted-foreground space-y-1">
          <li>• We extract structured facts from your resume (education, companies, skills, interests)</li>
          <li>• You confirm and add additional context (hometown, activities, preferred sectors)</li>
          <li>• Our algorithm matches you with 50+ Indian startup founders</li>
          <li>• You get personalized emails for each match based on commonalities</li>
          <li>• Review, edit, and send test emails to yourself</li>
        </ul>
      </div>
    </div>
  )
}

import { Badge } from '@/components/ui/badge'
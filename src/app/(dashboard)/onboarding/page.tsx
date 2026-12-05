'use client'

import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Check, ChevronRight, FileText, User, Target, Mail } from 'lucide-react'
import { cn } from '@/lib/utils'

const steps = [
  { id: 1, title: 'Upload Resume', description: 'Upload your CV (PDF) for fact extraction', href: '/dashboard/onboarding/upload', icon: FileText },
  { id: 2, title: 'Review Facts', description: 'Review and confirm extracted information', href: '/dashboard/onboarding/extract', icon: FileText },
  { id: 3, title: 'Add Details', description: 'Add hometown, high school, activities, interests', href: '/dashboard/onboarding/details', icon: User },
  { id: 4, title: 'Find Founders', description: 'Get matched with relevant startup founders', href: '/dashboard/matches', icon: Target },
]

export default function OnboardingPage() {
  const router = useRouter()
  const { data: session } = useSession()

  if (!session) return null

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Complete Your Profile</h1>
        <p className="text-muted-foreground mt-2">Set up your profile to get matched with relevant startup founders</p>
      </div>

      {/* Progress Indicator */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          {steps.map((step, index) => (
            <div key={step.id} className="flex flex-col items-center flex-1 relative">
              <div className={cn(
                'w-10 h-10 rounded-full flex items-center justify-center text-sm font-medium transition-all',
                index === 0 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
              )}>
                {index === 0 ? <Check className="h-5 w-5" /> : step.id}
              </div>
              <span className={cn('mt-2 text-xs text-center', index === 0 ? 'text-primary font-medium' : 'text-muted-foreground')}>
                {step.title}
              </span>
              {index < steps.length - 1 && (
                <div className="absolute top-5 left-[calc(50%+20px)] right-[calc(50%+20px)] h-1 bg-muted" />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Steps */}
      <div className="grid gap-4 md:grid-cols-2">
        {steps.map((step, index) => (
          <Card key={step.id} className={cn('relative overflow-hidden', index === 0 && 'ring-2 ring-primary')}>
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className={cn(
                  'w-12 h-12 rounded-lg flex items-center justify-center',
                  index === 0 ? 'bg-primary/10' : 'bg-muted/50'
                )}>
                  <step.icon className={cn('h-6 w-6', index === 0 ? 'text-primary' : 'text-muted-foreground')} />
                </div>
                <div>
                  <CardTitle className="text-lg">{step.title}</CardTitle>
                  <CardDescription className="text-sm">{step.description}</CardDescription>
                </div>
              </div>
              {index === 0 && (
                <div className="absolute top-4 right-4 bg-primary/10 text-primary text-xs px-2 py-1 rounded-full">
                  Current Step
                </div>
              )}
            </CardHeader>
            <CardContent>
              <Link href={step.href}>
                <Button className="w-full" variant={index === 0 ? 'default' : 'outline'} disabled={index > 0}>
                  {index === 0 ? 'Start' : 'Locked'}
                  <ChevronRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        ))}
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
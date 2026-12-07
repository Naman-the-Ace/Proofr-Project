'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ChevronRight, Sparkles } from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import { useOnboardingStore } from '@/lib/onboarding'
import { cn } from '@/lib/utils'

const SECTORS = [
  'Fintech', 'Edtech', 'SaaS', 'Consumer', 'Healthtech',
  'AI/ML', 'Quick Commerce', 'Social Commerce', 'Logistics',
  'DevTools', 'B2B', 'Climate', 'DeepTech', 'Gaming',
  'Crypto/Web3', 'AgriTech', 'EV/Mobility', 'Other'
]

export default function DetailsPage() {
  const router = useRouter()
  const { setAdditionalDetails, markStepComplete, setStep } = useOnboardingStore()
  const [formData, setFormData] = useState<{
    education: string
    companies: string
    skills: string
    hometown: string
    highSchool: string
    activities: string
    interests: string
    preferredSectors: string[]
  }>({
    education: '',
    companies: '',
    skills: '',
    hometown: '',
    highSchool: '',
    activities: '',
    interests: '',
    preferredSectors: [],
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isLoading, setIsLoading] = useState(true)

  // Prefill from whatever we already know about the user (resume extraction
  // plus anything saved earlier) so nothing has to be retyped.
  useEffect(() => {
    let cancelled = false

    const prefill = async () => {
      try {
        const response = await fetch('/api/profile')
        if (!response.ok) return
        const data = await response.json()
        const facts = data.facts || {}
        if (cancelled) return

        setFormData(prev => ({
          education: (facts.education || []).join(', ') || prev.education,
          companies: (facts.companies || []).join(', ') || prev.companies,
          skills: (facts.skills || []).join(', ') || prev.skills,
          hometown: facts.hometown || prev.hometown,
          highSchool: facts.highSchool || prev.highSchool,
          activities: (facts.activities || []).join(', ') || prev.activities,
          interests: (facts.interests || []).join(', ') || prev.interests,
          preferredSectors: facts.preferredSectors?.length
            ? facts.preferredSectors
            : prev.preferredSectors,
        }))
      } catch {
        // Prefill is best effort; the form still works without it.
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    prefill()
    return () => {
      cancelled = true
    }
  }, [])

  const handleSubmit = async () => {
    if (!formData.hometown.trim()) {
      toast({ title: 'Missing info', description: 'Please enter your hometown', variant: 'destructive' })
      return
    }

    setIsSubmitting(true)
    try {
      const splitList = (value: string) =>
        value.split(',').map(s => s.trim()).filter(Boolean)

      const additionalDetails = {
        education: splitList(formData.education),
        companies: splitList(formData.companies),
        skills: splitList(formData.skills),
        hometown: formData.hometown,
        highSchool: formData.highSchool,
        activities: splitList(formData.activities),
        interests: splitList(formData.interests),
        preferredSectors: formData.preferredSectors,
      }

      setAdditionalDetails(additionalDetails)

      const response = await fetch('/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(additionalDetails),
      })

      if (!response.ok) throw new Error('Failed to save')

      toast({ title: 'Profile complete!', description: 'Now finding your matches...' })
      markStepComplete(3)
      setStep(4)
      router.push('/matches')
    } catch {
      toast({ title: 'Error', description: 'Failed to save profile', variant: 'destructive' })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Add Personal Details</h1>
        <p className="text-muted-foreground mt-2">
          Tell us where you came from and we will find the founders you have the most in
          common with. Everything here can also be filled in from your resume.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            <CardTitle>Your Background</CardTitle>
          </div>
          <CardDescription>
            College, previous employer and skills carry the most weight in the matching
            algorithm, so fill those in first if you can.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <Label htmlFor="education">College / University</Label>
            <Textarea
              id="education"
              value={formData.education}
              onChange={(e) => setFormData(prev => ({ ...prev, education: e.target.value }))}
              placeholder="e.g., IIT Bombay, BITS Pilani (comma separated)"
              rows={2}
            />
            <p className="text-xs text-muted-foreground mt-1">
              The strongest signal in the whole matching algorithm — a shared alma mater is worth
              30% of the score.
            </p>
          </div>

          <div>
            <Label htmlFor="companies">Previous Companies</Label>
            <Textarea
              id="companies"
              value={formData.companies}
              onChange={(e) => setFormData(prev => ({ ...prev, companies: e.target.value }))}
              placeholder="e.g., Flipkart, Zerodha, Razorpay (comma separated)"
              rows={2}
            />
            <p className="text-xs text-muted-foreground mt-1">
              Worth 25% of the score, so a previous employer is nearly as strong as a shared college.
            </p>
          </div>

          <div>
            <Label htmlFor="skills">Skills</Label>
            <Textarea
              id="skills"
              value={formData.skills}
              onChange={(e) => setFormData(prev => ({ ...prev, skills: e.target.value }))}
              placeholder="e.g., Python, Payments, React, SQL (comma separated)"
              rows={2}
            />
          </div>

          <div>
            <Label htmlFor="hometown">Hometown *</Label>
            <Input
              id="hometown"
              value={formData.hometown}
              onChange={(e) => setFormData(prev => ({ ...prev, hometown: e.target.value }))}
              placeholder="e.g., Mumbai, Maharashtra"
              required
            />
          </div>

          <div>
            <Label htmlFor="highSchool">High School</Label>
            <Input
              id="highSchool"
              value={formData.highSchool}
              onChange={(e) => setFormData(prev => ({ ...prev, highSchool: e.target.value }))}
              placeholder="e.g., Delhi Public School, RK Puram"
            />
          </div>

          <div>
            <Label htmlFor="activities">Activities & Extracurriculars</Label>
              <Textarea
              id="activities"
              value={formData.activities}
              onChange={(e) => setFormData(prev => ({ ...prev, activities: e.target.value }))}
              placeholder="e.g., Cricket, Debate Club, Hackathons, Volunteering (comma separated)"
              rows={3}
            />
          </div>

          <div>
            <Label htmlFor="interests">Personal Interests</Label>
            <Textarea
              id="interests"
              value={formData.interests}
              onChange={(e) => setFormData(prev => ({ ...prev, interests: e.target.value }))}
              placeholder="e.g., Photography, Hiking, Reading Sci-Fi, Angel Investing (comma separated)"
              rows={3}
            />
          </div>

          <div>
            <Label>Preferred Sectors *</Label>
            <div className="flex flex-wrap gap-2 mt-2">
              {SECTORS.map(sector => {
                const selected = formData.preferredSectors.includes(sector)
                return (
                  <button
                    key={sector}
                    type="button"
                    onClick={() => setFormData(prev => ({
                      ...prev,
                      preferredSectors: selected
                        ? prev.preferredSectors.filter(s => s !== sector)
                        : [...prev.preferredSectors, sector],
                    }))}
                    aria-pressed={selected}
                    className={cn(
                      'px-3 py-1.5 rounded-full text-sm border transition-colors',
                      selected
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background hover:bg-muted border-input'
                    )}
                  >
                    {sector}
                  </button>
                )
              })}
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              {formData.preferredSectors.length > 0
                ? `${formData.preferredSectors.length} selected`
                : 'Pick one or more. Leave empty for no sector preference.'}
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="mt-6 flex justify-end gap-4">
        <Button variant="outline" onClick={() => router.push('/onboarding/extract')}>
          Back
        </Button>
        <Button onClick={handleSubmit} disabled={isSubmitting || isLoading} size="lg">
          {isSubmitting ? 'Finding Matches...' : 'Find Founders'}
          <ChevronRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
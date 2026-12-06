'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ChevronRight, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { toast } from '@/hooks/use-toast'
import { useOnboardingStore } from '@/lib/onboarding'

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
    hometown: string
    highSchool: string
    activities: string
    interests: string
    preferredSectors: string[]
  }>({
    hometown: '',
    highSchool: '',
    activities: '',
    interests: '',
    preferredSectors: [],
  })
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async () => {
    if (!formData.hometown.trim()) {
      toast({ title: 'Missing info', description: 'Please enter your hometown', variant: 'destructive' })
      return
    }

    setIsSubmitting(true)
    try {
      const additionalDetails = {
        hometown: formData.hometown,
        highSchool: formData.highSchool,
        activities: formData.activities.split(',').map(s => s.trim()).filter(Boolean),
        interests: formData.interests.split(',').map(s => s.trim()).filter(Boolean),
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
      router.push('/dashboard/matches')
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to save profile', variant: 'destructive' })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Add Personal Details</h1>
        <p className="text-muted-foreground mt-2">Help us find better matches by sharing more about you</p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            <CardTitle>Additional Context</CardTitle>
          </div>
          <CardDescription>This helps us find founders with shared background and interests</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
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
            <Select
              value={formData.preferredSectors as unknown as string}
              onValueChange={(value) => setFormData(prev => ({ ...prev, preferredSectors: value as unknown as string[] }))}
              multiple
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select sectors you're interested in..." />
              </SelectTrigger>
              <SelectContent>
                {SECTORS.map((sector) => (
                  <SelectItem key={sector} value={sector}>{sector}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <div className="mt-6 flex justify-end gap-4">
        <Button variant="outline" onClick={() => router.push('/dashboard/onboarding/extract')}>
          Back
        </Button>
        <Button onClick={handleSubmit} disabled={isSubmitting} size="lg">
          {isSubmitting ? 'Finding Matches...' : 'Find Founders'}
          <ChevronRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Loader2, Sparkles, ChevronRight } from 'lucide-react';
import { toast } from '@/hooks/use-toast'
import { useOnboardingStore } from '@/lib/onboarding'

interface FactsData {
  education: string[]
  companies: string[]
  skills: string[]
  interests: string[]
  hometown: string
  highSchool: string
  activities: string[]
}

export default function ExtractPage() {
  const router = useRouter()
  const { setExtractedFacts, markStepComplete, setStep } = useOnboardingStore()
  const [facts, setFacts] = useState<FactsData>({
    education: [],
    companies: [],
    skills: [],
    interests: [],
    hometown: '',
    highSchool: '',
    activities: [],
  })
  const [isLoading, setIsLoading] = useState(true)
  const [editing, setEditing] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')

  const loadFacts = useCallback(async () => {
    try {
      const response = await fetch('/api/profile')
      if (response.ok) {
        const data = await response.json()
        if (data.facts) {
          setFacts(data.facts)
          setExtractedFacts(data.facts)
        }
      }
    } catch (error) {
      console.error('Failed to load facts:', error)
    } finally {
      setIsLoading(false)
    }
  }, [setExtractedFacts])

  useEffect(() => {
    loadFacts()
  }, [loadFacts])

  const handleSave = async () => {
    try {
      const response = await fetch('/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(facts),
      })

      if (!response.ok) throw new Error('Failed to save')

      toast({ title: 'Saved', description: 'Profile updated successfully' })
      markStepComplete(2)
      setStep(3)
      router.push('/dashboard/onboarding/details')
    } catch {
      toast({ title: 'Error', description: 'Failed to save profile', variant: 'destructive' })
    }
  }

  const startEditing = (field: string, value: string) => {
    setEditing(field)
    setEditValue(value)
  }

  const saveEdit = () => {
    if (!editing) return
    const key = editing as keyof FactsData
    if (Array.isArray(facts[key])) {
      addArrayItem(key, editValue)
    } else {
      setFacts(prev => ({ ...prev, [key]: editValue }))
    }
    setEditing(null)
  }

  const addArrayItem = (field: keyof FactsData, value: string) => {
    if (!value.trim()) return
    const current = facts[field] as string[]
    if (!current.includes(value.trim())) {
      setFacts(prev => ({ ...prev, [field]: [...current, value.trim()] }))
    }
  }

  const removeArrayItem = (field: keyof FactsData, index: number) => {
    const current = facts[field] as string[]
    setFacts(prev => ({ ...prev, [field]: current.filter((_, i) => i !== index) }))
  }

  if (isLoading) {
    return (
      <div className="max-w-2xl mx-auto">
        <Card>
          <CardContent className="py-12 text-center">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
            <p className="mt-4 text-muted-foreground">Loading extracted facts...</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  const arrayFields: (keyof FactsData)[] = ['education', 'companies', 'skills', 'interests', 'activities']
  const stringFields: (keyof FactsData)[] = ['hometown', 'highSchool']

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Review Extracted Facts</h1>
        <p className="text-muted-foreground mt-2">Review and edit the information we extracted from your resume. Click any field to edit.</p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            <CardTitle>AI-Extracted Information</CardTitle>
          </div>
          <CardDescription>Edit any field by clicking on it. Changes are saved automatically.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {arrayFields.map((field) => (
            <div key={field} className="space-y-2">
              <Label className="text-sm font-medium capitalize">{field}</Label>
              <div className="flex flex-wrap gap-2">
                {(facts[field] as string[]).map((item, index) => (
                  <span key={index} className="inline-flex items-center gap-1 px-3 py-1 bg-muted rounded-full text-sm">
                    {item}
                    <button
                      onClick={() => removeArrayItem(field, index)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      ×
                    </button>
                  </span>
                ))}
                {editing === field ? (
                  <div className="flex gap-2">
                    <input
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && saveEdit()}
                      onBlur={saveEdit}
                      autoFocus
                      className="flex-1 min-w-[200px] px-3 py-1 text-sm border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary"
                      placeholder={`Add ${field.slice(0, -1)}...`}
                    />
                  </div>
                ) : (
                  <button
                    onClick={() => startEditing(field, '')}
                    className="px-3 py-1 text-sm text-primary hover:text-primary/80"
                  >
                    + Add {field.slice(0, -1)}
                  </button>
                )}
              </div>
            </div>
          ))}

          <div className="border-t pt-6 space-y-4">
            {stringFields.map((field) => (
              <div key={field}>
                <Label className="text-sm font-medium capitalize">{field === 'highSchool' ? 'High School' : field}</Label>
                {editing === field ? (
                  <Input
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && saveEdit()}
                    onBlur={saveEdit}
                    autoFocus
                    placeholder={`Enter your ${field === 'highSchool' ? 'high school' : field}`}
                  />
                ) : (
                  <button
                    onClick={() => startEditing(field, facts[field] as string)}
                    className="w-full px-3 py-2 text-left border border-input rounded-md bg-background hover:bg-accent focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    {facts[field] || `Click to add ${field === 'highSchool' ? 'high school' : field}`}
                  </button>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="mt-6 flex justify-end gap-4">
        <Button variant="outline" onClick={() => router.push('/dashboard/onboarding/upload')}>
          Back
        </Button>
        <Button onClick={handleSave}>
          Continue to Details
          <ChevronRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
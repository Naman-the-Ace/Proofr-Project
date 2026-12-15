'use client'

import { useState, useEffect, useCallback } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Building2, MapPin, GraduationCap, Briefcase, Mail, Linkedin, Twitter, Sparkles, Loader2, CheckCircle, Send } from 'lucide-react'
import { toast } from '@/hooks/use-toast'

interface FounderProfile {
  id: string
  fullName: string
  role: string
  emailPattern: string | null
  verifiedEmail: string | null
  emailConfidence: number | null
  linkedinUrl: string | null
  twitterUrl: string | null
  education: string[]
  previousCompanies: string[]
  skills: string[]
  interests: string[]
  hometown: string | null
  graduationYear: number | null
  achievements: string[]
  startup: {
    id: string
    name: string
    domain: string
    sector: string
    stage: string
    locationCity: string
    locationState: string
    description: string | null
    logoUrl: string | null
    employeeCount: number | null
    fundingTotalUsd: number | null
  }
  matchReasons: string[]
}

export default function ProfilePage() {
  const params = useParams()
  const founderId = params.id as string
  const [founder, setFounder] = useState<FounderProfile | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('overview')
  const [isGeneratingEmail, setIsGeneratingEmail] = useState(false)
  const [generatedEmail, setGeneratedEmail] = useState<{ subject: string; body: string } | null>(null)
  const [subjectDraft, setSubjectDraft] = useState('')
  const [bodyDraft, setBodyDraft] = useState('')

  const loadFounder = useCallback(async () => {
    try {
      const response = await fetch(`/api/founders/${founderId}`)
      if (!response.ok) throw new Error('Failed to load founder')
      const data = await response.json()
      setFounder(data.founder)
    } catch {
      toast({ title: 'Error', description: 'Failed to load profile', variant: 'destructive' })
    } finally {
      setIsLoading(false)
    }
  }, [founderId])

  useEffect(() => {
    loadFounder()
  }, [loadFounder])

  const handleGenerateEmail = async () => {
    if (!founder) return
    setIsGeneratingEmail(true)
    try {
      const userResponse = await fetch('/api/profile')
      if (!userResponse.ok) throw new Error('Profile not found')
      const userData = await userResponse.json()
      if (userData.onboardingComplete === false) {
        throw new Error('Complete your profile before generating emails')
      }
      const userFacts = userData.facts

      const response = await fetch('/api/emails/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          founderId: founder.id,
          userFacts,
        }),
      })

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}))
        throw new Error(payload.message || 'Failed to generate email')
      }

      const data = await response.json()
      const email = { subject: data.subject, body: data.body }
      setGeneratedEmail(email)
      setSubjectDraft(email.subject)
      setBodyDraft(email.body)
      toast({ title: 'Email generated', description: 'Review and edit before sending' })
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to generate email',
        variant: 'destructive',
      })
    } finally {
      setIsGeneratingEmail(false)
    }
  }

  const handleSendTest = async () => {
    if (!founder) return
    const subject = subjectDraft.trim() || generatedEmail?.subject || ''
    const body = bodyDraft.trim() || generatedEmail?.body || ''
    if (!subject || !body) {
      toast({ title: 'Nothing to send', description: 'Generate an email first', variant: 'destructive' })
      return
    }
    try {
      const response = await fetch('/api/emails/send-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          founderId: founder.id,
          subject,
          body,
        }),
      })

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}))
        throw new Error(payload.message || 'Failed to send')
      }
      toast({ title: 'Test email sent', description: 'Check your inbox' })
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to send test email',
        variant: 'destructive',
      })
    }
  }

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto">
        <Card>
          <CardContent className="py-12 text-center">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
            <p className="mt-4 text-muted-foreground">Loading profile...</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!founder) {
    return (
      <div className="max-w-4xl mx-auto">
        <Card className="text-center py-12">
          <CardContent>
            <h3 className="text-lg font-medium mb-2">Profile not found</h3>
            <Button variant="outline" onClick={() => window.history.back()}>
              Back to Matches
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const { startup } = founder

  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <div className="mb-6 space-y-6">
        <div>
          <Button variant="outline" onClick={() => window.history.back()}>
            Back to Matches
          </Button>
          <div className="flex items-start gap-4">
            <Avatar className="h-16 w-16">
              <AvatarFallback className="text-2xl font-bold">
                {founder.fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
              </AvatarFallback>
            </Avatar>
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-3xl font-bold">{founder.fullName}</h1>
                <Badge variant="secondary">{founder.role}</Badge>
              </div>
              <div className="flex flex-wrap items-center gap-4 mt-1 text-muted-foreground">
                <Link href={`/profile/${founder.id}`} className="font-medium hover:text-primary flex items-center gap-1">
                  <Building2 className="h-4 w-4" />
                  {startup.name}
                </Link>
                <span className="flex items-center gap-1">
                  <MapPin className="h-4 w-4" />
                  {startup.locationCity}, {startup.locationState}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Match Reasons */}
        {founder.matchReasons.length > 0 && (
          <Card className="mb-6 border-primary/20">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-primary" />
                <CardTitle>Why This Match</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {founder.matchReasons.map((reason, i) => (
                  <Badge key={i} variant="outline" className="gap-1">
                    {reason}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="experience">Experience</TabsTrigger>
            <TabsTrigger value="education">Education</TabsTrigger>
            <TabsTrigger value="email">Email draft</TabsTrigger>
          </TabsList>

          <TabsContent value="overview">
            <div className="grid gap-6 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Company: {founder.startup.name}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{founder.startup.sector}</Badge>
                    <Badge variant="outline">{founder.startup.stage}</Badge>
                  </div>
                  <p className="text-muted-foreground">{founder.startup.description || 'No description available'}</p>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span>📍 {founder.startup.locationCity}, {founder.startup.locationState}</span>
                    <span>•</span>
                    <span>👥 {founder.startup.employeeCount ? `${founder.startup.employeeCount}+ employees` : 'Team size not disclosed'}</span>
                  </div>
                  {founder.startup.fundingTotalUsd && (
                    <div className="text-sm text-muted-foreground">
                      💰 Total Funding: ${(founder.startup.fundingTotalUsd / 1e6).toFixed(1)}M
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Contact</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {(founder.verifiedEmail || founder.emailPattern) && (
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4" />
                      <span className="font-medium">
                        {founder.verifiedEmail || founder.emailPattern}
                      </span>
                      {founder.verifiedEmail ? (
                        <Badge variant="success" className="text-xs">
                          verified mailbox
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-xs">
                          inferred{ founder.emailConfidence ? ` · ${founder.emailConfidence}% confidence` : '' }
                        </Badge>
                      )}
                    </div>
                  )}
                  {founder.linkedinUrl && (
                    <a href={founder.linkedinUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm hover:text-primary">
                      <Linkedin className="h-4 w-4" />
                      LinkedIn Profile
                    </a>
                  )}
                  {founder.twitterUrl && (
                    <a href={founder.twitterUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm hover:text-primary">
                      <Twitter className="h-4 w-4" />
                      Twitter
                    </a>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="experience">
            <Card>
              <CardHeader>
                <CardTitle>Professional Experience</CardTitle>
              </CardHeader>
              <CardContent>
                {founder.previousCompanies.length > 0 ? (
                  <div className="space-y-4">
                    {founder.previousCompanies.map((company, i) => (
                      <div key={i} className="flex items-start gap-4 pb-4 border-b last:border-0">
                        <Briefcase className="h-5 w-5 text-muted-foreground mt-0.5 flex-shrink-0" />
                        <div>
                          <p className="font-medium">{company}</p>
                          <p className="text-sm text-muted-foreground">Previous role</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted-foreground">No previous companies listed</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Skills</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {founder.skills.map((skill, i) => (
                    <Badge key={i} variant="outline">{skill}</Badge>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Interests</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {founder.interests.map((interest, i) => (
                    <Badge key={i} variant="secondary">{interest}</Badge>
                  ))}
                </div>
              </CardContent>
            </Card>

            {founder.achievements.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Achievements</CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2">
                    {founder.achievements.map((achievement, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        <CheckCircle className="h-4 w-4 text-green-500 flex-shrink-0" />
                        {achievement}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="education">
            <Card>
              <CardHeader>
                <CardTitle>Education</CardTitle>
              </CardHeader>
              <CardContent>
                {founder.education.length > 0 ? (
                  <div className="space-y-3">
                    {founder.education.map((edu, i) => (
                      <div key={i} className="flex items-start gap-4">
                        <GraduationCap className="h-5 w-5 text-muted-foreground flex-shrink-0 mt-0.5" />
                        <p>{edu}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted-foreground">No education information available</p>
                )}
              </CardContent>
            </Card>

            {founder.graduationYear && (
              <Card>
                <CardHeader>
                  <CardTitle>Graduation Year</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold">{founder.graduationYear}</p>
                </CardContent>
              </Card>
            )}

            {founder.hometown && (
              <Card>
                <CardHeader>
                  <CardTitle>Hometown</CardTitle>
                </CardHeader>
                <CardContent>
                  <p>{founder.hometown}</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="email">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Generate Personalized Email</CardTitle>
                  <Button onClick={handleGenerateEmail} disabled={isGeneratingEmail}>
                    {isGeneratingEmail ? 'Generating...' : 'Generate Email'}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {generatedEmail ? (
                  <div className="space-y-4">
                    <div>
                      <label htmlFor="email-subject" className="block text-sm font-medium mb-1">
                        Subject
                      </label>
                      <input
                        id="email-subject"
                        type="text"
                        value={subjectDraft}
                        onChange={e => setSubjectDraft(e.target.value)}
                        className="w-full px-3 py-2 border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                    <div>
                      <label htmlFor="email-body" className="block text-sm font-medium mb-1">
                        Body
                      </label>
                      <textarea
                        id="email-body"
                        value={bodyDraft}
                        onChange={e => setBodyDraft(e.target.value)}
                        rows={12}
                        className="w-full px-3 py-2 border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary font-mono text-sm"
                      />
                    </div>
                    <div className="flex gap-4">
                      <Button onClick={handleSendTest} variant="default">
                        <Send className="mr-2 h-4 w-4" />
                        Send Test Email to Me
                      </Button>
                      <Button variant="outline" onClick={handleGenerateEmail} disabled={isGeneratingEmail}>
                        {isGeneratingEmail ? 'Regenerating...' : 'Regenerate'}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <p className="text-muted-foreground mb-4">Click &ldquo;Generate Email&rdquo; to create a personalized cold email based on your commonalities with {founder.fullName}</p>
                    <div className="bg-muted/50 p-4 rounded-lg text-left text-sm">
                      <p className="font-medium mb-2">Email will include:</p>
                      <ul className="space-y-1 text-muted-foreground">
                        <li>• Opens with your specific commonality</li>
                        <li>• References {founder.startup.name}&rsquo;s work in {founder.startup.sector.toLowerCase()}</li>
                        <li>• Clear, low-friction ask (15-min call)</li>
                        <li>• Your name and attachment mention</li>
                      </ul>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

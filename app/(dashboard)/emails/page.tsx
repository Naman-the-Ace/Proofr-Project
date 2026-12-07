'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Edit2, RefreshCw, Mail, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils'
import { toast } from '@/hooks/use-toast'

interface EmailDraft {
  id: string
  founderId: string
  subject: string
  body: string
  status: 'DRAFT' | 'SENT' | 'OPENED' | 'REPLIED' | 'MEETING_BOOKED'
  sentAt: string | null
  founder: {
    fullName: string
    role: string
    emailPattern: string | null
    verifiedEmail: string | null
    emailConfidence: number | null
    startup: {
      name: string
      sector: string
    }
  }
  matchReasons: string[]
}

interface EditValues {
  subject: string
  body: string
}

const TABS = ['all', 'DRAFT', 'SENT', 'REPLIED'] as const

export default function EmailsPage() {
  const [emails, setEmails] = useState<EmailDraft[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<string>('all')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [edits, setEdits] = useState<Record<string, EditValues>>({})
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    loadEmails()
  }, [])

  const loadEmails = async () => {
    try {
      const response = await fetch('/api/emails')
      if (!response.ok) throw new Error('Failed to load emails')
      const data = await response.json()
      setEmails(data.emails || [])
    } catch {
      toast({ title: 'Error', description: 'Failed to load emails', variant: 'destructive' })
    } finally {
      setIsLoading(false)
    }
  }

  const countFor = (tab: string) =>
    tab === 'all' ? emails.length : emails.filter(e => e.status === tab).length

  const emailsFor = (tab: string) =>
    tab === 'all' ? emails : emails.filter(e => e.status === tab)

  const handleRegenerate = async (email: EmailDraft) => {
    setBusyId(email.id)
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
          founderId: email.founderId,
          userFacts,
        }),
      })

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}))
        throw new Error(payload.message || 'Failed to regenerate')
      }

      const newEmail = await response.json()
      const subject = newEmail.subject
      const body = newEmail.body
      setEmails(prev => prev.map(e => e.id === email.id ? { ...e, subject, body } : e))
      setEdits(prev => {
        const next = { ...prev }
        delete next[email.id]
        return next
      })
      toast({ title: 'Regenerated', description: 'New email generated' })
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to regenerate email',
        variant: 'destructive',
      })
    } finally {
      setBusyId(null)
    }
  }

  const startEdit = (email: EmailDraft) => {
    setEditingId(email.id)
    setEdits(prev => ({
      ...prev,
      [email.id]: { subject: email.subject, body: email.body },
    }))
  }

  const cancelEdit = (emailId: string) => {
    setEditingId(null)
    setEdits(prev => {
      const next = { ...prev }
      delete next[emailId]
      return next
    })
  }

  const setEditValue = (emailId: string, key: keyof EditValues, value: string) => {
    setEdits(prev => ({
      ...prev,
      [emailId]: {
        subject: prev[emailId]?.subject ?? '',
        body: prev[emailId]?.body ?? '',
        [key]: value,
      },
    }))
  }

  const saveEdit = async (email: EmailDraft) => {
    const values = edits[email.id]
    if (!values) return
    setBusyId(email.id)
    try {
      const response = await fetch(`/api/emails/${email.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject: values.subject, body: values.body }),
      })

      if (!response.ok) throw new Error('Failed to save')

      setEmails(prev => prev.map(e => e.id === email.id ? { ...e, subject: values.subject, body: values.body } : e))
      cancelEdit(email.id)
      toast({ title: 'Saved', description: 'Email updated' })
    } catch {
      toast({ title: 'Error', description: 'Failed to save email', variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  const handleSendTest = async (email: EmailDraft) => {
    // Use the values being edited for *this* email only, never another
    // email's draft.
    const values = edits[email.id]
    const subject = values?.subject.trim() || email.subject
    const body = values?.body.trim() || email.body
    setBusyId(email.id)
    try {
      const response = await fetch('/api/emails/send-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          founderId: email.founderId,
          subject,
          body,
        }),
      })

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}))
        throw new Error(payload.message || 'Failed to send')
      }

      setEmails(prev => prev.map(e => e.id === email.id ? { ...e, status: 'SENT', sentAt: new Date().toISOString() } : e))
      toast({ title: 'Test email sent', description: 'Check your inbox' })
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to send test email',
        variant: 'destructive',
      })
    } finally {
      setBusyId(null)
    }
  }

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      DRAFT: 'bg-gray-100 text-gray-700',
      SENT: 'bg-blue-100 text-blue-700',
      OPENED: 'bg-green-100 text-green-700',
      REPLIED: 'bg-purple-100 text-purple-700',
      MEETING_BOOKED: 'bg-yellow-100 text-yellow-700',
    }
    return colors[status] || 'bg-gray-100 text-gray-700'
  }

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Email Drafts</h1>
          <p className="text-muted-foreground mt-1">{emails.length} emails ready to review</p>
        </div>
        <Button variant="outline" onClick={loadEmails} disabled={isLoading}>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Refresh
        </Button>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="mb-6">
        <TabsList>
          {TABS.map(tab => (
            <TabsTrigger key={tab} value={tab}>
              {tab === 'all' ? 'All' : tab.charAt(0) + tab.slice(1).toLowerCase()} ({countFor(tab)})
            </TabsTrigger>
          ))}
        </TabsList>

        {TABS.map(tab => (
          <TabsContent key={tab} value={tab}>
            <EmailList
              emails={emailsFor(tab)}
              isLoading={isLoading}
              editingId={editingId}
              edits={edits}
              busyId={busyId}
              setEditValue={setEditValue}
              onStartEdit={startEdit}
              onCancelEdit={cancelEdit}
              onSaveEdit={saveEdit}
              onRegenerate={handleRegenerate}
              onSendTest={handleSendTest}
              getStatusColor={getStatusColor}
            />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}

function EmailList({
  emails,
  isLoading,
  editingId,
  edits,
  busyId,
  setEditValue,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onRegenerate,
  onSendTest,
  getStatusColor,
}: {
  emails: EmailDraft[]
  isLoading: boolean
  editingId: string | null
  edits: Record<string, EditValues>
  busyId: string | null
  setEditValue: (emailId: string, key: keyof EditValues, value: string) => void
  onStartEdit: (email: EmailDraft) => void
  onCancelEdit: (emailId: string) => void
  onSaveEdit: (email: EmailDraft) => void
  onRegenerate: (email: EmailDraft) => void
  onSendTest: (email: EmailDraft) => void
  getStatusColor: (status: string) => string
}) {
  if (isLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {[...Array(6)].map((_, i) => (
          <Card key={i} className="animate-pulse">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="h-12 w-12 rounded-full bg-muted" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-3/4 bg-muted rounded" />
                  <div className="h-3 w-1/2 bg-muted rounded" />
                  <div className="h-3 w-1/3 bg-muted rounded" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    )
  }

  if (emails.length === 0) {
    return (
      <Card className="text-center py-12">
        <CardContent>
          <Mail className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
          <h3 className="text-lg font-medium mb-2">No emails here</h3>
          <p className="text-muted-foreground mb-4">Generate emails from the Matches page</p>
          <Button onClick={() => { window.location.href = '/matches' }}>
            Find Founders
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      {emails.map(email => (
        <EmailCard
          key={email.id}
          email={email}
          editingId={editingId}
          editValues={edits[email.id]}
          isBusy={busyId === email.id}
          setEditValue={(key, value) => setEditValue(email.id, key, value)}
          onStartEdit={onStartEdit}
          onCancelEdit={onCancelEdit}
          onSaveEdit={onSaveEdit}
          onRegenerate={onRegenerate}
          onSendTest={onSendTest}
          getStatusColor={getStatusColor}
        />
      ))}
    </div>
  )
}

function EmailCard({
  email,
  editingId,
  editValues,
  isBusy,
  setEditValue,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onRegenerate,
  onSendTest,
  getStatusColor,
}: {
  email: EmailDraft
  editingId: string | null
  editValues: EditValues | undefined
  isBusy: boolean
  setEditValue: (key: keyof EditValues, value: string) => void
  onStartEdit: (email: EmailDraft) => void
  onCancelEdit: (emailId: string) => void
  onSaveEdit: (email: EmailDraft) => void
  onRegenerate: (email: EmailDraft) => void
  onSendTest: (email: EmailDraft) => void
  getStatusColor: (status: string) => string
}) {
  const isEditing = editingId === email.id

  return (
    <Card className={cn('overflow-hidden', isEditing && 'ring-2 ring-primary')}>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4 flex-1 min-w-0">
            <div className="relative">
              <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
                <span className="text-lg font-bold text-primary">
                  {email.founder.fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                </span>
              </div>
              {email.founder.verifiedEmail && (
                <Badge className="absolute -bottom-1 -right-1 bg-green-100 text-green-700 text-xs">
                  Verified
                </Badge>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-lg truncate">{email.founder.fullName}</span>
                <Badge variant="outline" className="text-xs">{email.founder.role}</Badge>
              </div>
              <div className="flex items-center gap-1 text-sm text-muted-foreground">
                <span className="font-medium">{email.founder.startup.name}</span>
                <span>•</span>
                <Badge variant="secondary" className="text-xs">{email.founder.startup.sector}</Badge>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge className={cn('text-xs', getStatusColor(email.status))}>
              {email.status}
            </Badge>
            {email.sentAt && (
              <span className="text-xs text-muted-foreground">
                Sent {new Date(email.sentAt).toLocaleDateString()}
              </span>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 pt-0">
        {isEditing ? (
          <div className="space-y-4">
            <div>
              <Label className="block text-sm font-medium mb-1">Subject</Label>
              <Input
                value={editValues?.subject ?? ''}
                onChange={e => setEditValue('subject', e.target.value)}
                placeholder="Email subject"
              />
            </div>
            <div>
              <Label className="block text-sm font-medium mb-1">Body</Label>
              <Textarea
                value={editValues?.body ?? ''}
                onChange={e => setEditValue('body', e.target.value)}
                rows={10}
                placeholder="Email body"
                className="font-mono text-sm"
              />
            </div>
            <div className="flex gap-2">
              <Button onClick={() => onSaveEdit(email)} disabled={isBusy}>Save</Button>
              <Button variant="outline" onClick={() => onCancelEdit(email.id)} disabled={isBusy}>Cancel</Button>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <Label className="block text-sm font-medium">Subject</Label>
              <p className="font-mono text-sm bg-muted px-3 py-2 rounded">{email.subject}</p>
            </div>
            <div className="space-y-2">
              <Label className="block text-sm font-medium">Body</Label>
              <p className="font-mono text-sm bg-muted px-3 py-2 rounded whitespace-pre-wrap max-h-48 overflow-auto">{email.body}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => onStartEdit(email)}>
                <Edit2 className="mr-2 h-4 w-4" />
                Edit
              </Button>
              <Button onClick={() => onRegenerate(email)} variant="outline" disabled={isBusy}>
                {isBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                Regenerate
              </Button>
              <Button onClick={() => onSendTest(email)} variant="default" disabled={isBusy}>
                {isBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
                Send Test
              </Button>
            </div>
            {email.matchReasons && email.matchReasons.length > 0 && (
              <div className="pt-4 border-t flex flex-wrap gap-1.5">
                {email.matchReasons.map((reason, i) => (
                  <Badge key={i} variant="outline" className="text-xs gap-1">
                    {reason}
                  </Badge>
                ))}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}

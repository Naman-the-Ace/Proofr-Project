'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Send, Edit2, RefreshCw, ChevronRight, Mail, CheckCircle, Loader2 } from 'lucide-react'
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

export default function EmailsPage() {
  const [emails, setEmails] = useState<EmailDraft[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('all')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editSubject, setEditSubject] = useState('')
  const [editBody, setEditBody] = useState('')

  useEffect(() => {
    loadEmails()
  }, [])

  const loadEmails = async () => {
    try {
      const response = await fetch('/api/emails')
      if (!response.ok) throw new Error('Failed to load emails')
      const data = await response.json()
      setEmails(data.emails || [])
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to load emails', variant: 'destructive' })
    } finally {
      setIsLoading(false)
    }
  }

  const filteredEmails = emails.filter(e => {
    if (activeTab === 'all') return true
    return e.status === activeTab
  })

  const handleRegenerate = async (email: EmailDraft) => {
    try {
      const userResponse = await fetch('/api/profile')
      const userData = await userResponse.json()
      const userFacts = userData.facts

      const response = await fetch('/api/emails/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          founderId: email.founderId,
          userFacts,
        }),
      })

      if (!response.ok) throw new Error('Failed to regenerate')

      const newEmail = await response.json()
      setEmails(prev => prev.map(e => e.id === email.id ? { ...e, subject: newEmail.subject, body: newEmail.body } : e))
      toast({ title: 'Regenerated', description: 'New email generated' })
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to regenerate email', variant: 'destructive' })
    }
  }

  const startEdit = (email: EmailDraft) => {
    setEditingId(email.id)
    setEditSubject(email.subject)
    setEditBody(email.body)
  }

  const saveEdit = async (email: EmailDraft) => {
    try {
      const response = await fetch(`/api/emails/${email.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject: editSubject, body: editBody }),
      })

      if (!response.ok) throw new Error('Failed to save')

      setEmails(prev => prev.map(e => e.id === email.id ? { ...e, subject: editSubject, body: editBody } : e))
      setEditingId(null)
      toast({ title: 'Saved', description: 'Email updated' })
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to save email', variant: 'destructive' })
    }
  }

  const handleSendTest = async (email: EmailDraft) => {
    try {
      const response = await fetch('/api/emails/send-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          founderId: email.founderId,
          subject: editSubject || email.subject,
          body: editBody || email.body,
        }),
      })

      if (!response.ok) throw new Error('Failed to send')

      setEmails(prev => prev.map(e => e.id === email.id ? { ...e, status: 'SENT', sentAt: new Date().toISOString() } : e))
      toast({ title: 'Test email sent', description: 'Check your inbox' })
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to send test email', variant: 'destructive' })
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
          <TabsTrigger value="all">All ({emails.length})</TabsTrigger>
          <TabsTrigger value="DRAFT">Draft ({emails.filter(e => e.status === 'DRAFT').length})</TabsTrigger>
          <TabsTrigger value="SENT">Sent ({emails.filter(e => e.status === 'SENT').length})</TabsTrigger>
          <TabsTrigger value="REPLIED">Replied ({emails.filter(e => e.status === 'REPLIED').length})</TabsTrigger>
        </TabsList>

        <TabsContent value="all">
          {isLoading ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[...Array(6)].map((_, i) => (
                <Card key={i} className="animate-pulse">
                  <CardContent className="pt-6">
                    <div className="flex items-center gap-4">
                      <div className="h-12 w-12 rounded-full bg-muted" />
                      <div className="flex-1 space-y-2">
                        <div className="h-4 w-3/4 bg-muted rounded" />
                        <div className="h-3 w-1/2 bg-muted rounded" />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : filteredEmails.length === 0 ? (
            <Card className="text-center py-12">
              <CardContent>
                <Mail className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                <h3 className="text-lg font-medium mb-2">No emails yet</h3>
                <p className="text-muted-foreground mb-4">Generate emails from the Matches page</p>
                <Button onClick={() => window.location.href = '/dashboard/matches'}>
                  Find Founders
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {filteredEmails.map((email) => (
                <EmailCard
                  key={email.id}
                  email={email}
                  editingId={editingId}
                  editSubject={editSubject}
                  editBody={editBody}
                  setEditSubject={setEditSubject}
                  setEditBody={setEditBody}
                  onStartEdit={startEdit}
                  onSaveEdit={saveEdit}
                  onRegenerate={handleRegenerate}
                  onSendTest={handleSendTest}
                  getStatusColor={getStatusColor}
                />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}

function EmailCard({
  email,
  editingId,
  editSubject,
  editBody,
  setEditSubject,
  setEditBody,
  onStartEdit,
  onSaveEdit,
  onRegenerate,
  onSendTest,
  getStatusColor,
}: {
  email: EmailDraft
  editingId: string | null
  editSubject: string
  editBody: string
  setEditSubject: (v: string) => void
  setEditBody: (v: string) => void
  onStartEdit: (email: EmailDraft) => void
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
              {email.founder.verifiedEmail && email.founder.emailConfidence && email.founder.emailConfidence > 70 && (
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
                value={editSubject}
                onChange={e => setEditSubject(e.target.value)}
                placeholder="Email subject"
              />
            </div>
            <div>
              <Label className="block text-sm font-medium mb-1">Body</Label>
              <Textarea
                value={editBody}
                onChange={e => setEditBody(e.target.value)}
                rows={10}
                placeholder="Email body"
                className="font-mono text-sm"
              />
            </div>
            <div className="flex gap-2">
              <Button onClick={() => onSaveEdit(email)}>Save</Button>
              <Button variant="outline" onClick={() => onStartEdit({ ...email, id: '' })}>Cancel</Button>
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
              <Button onClick={() => onRegenerate(email)} variant="outline">
                <RefreshCw className="mr-2 h-4 w-4" />
                Regenerate
              </Button>
              <Button onClick={() => onSendTest(email)} variant="default">
                <Mail className="mr-2 h-4 w-4" />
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
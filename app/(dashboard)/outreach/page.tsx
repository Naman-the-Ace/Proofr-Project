'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Mail, Users, MoreHorizontal, Download, FileSpreadsheet, Send, FlaskConical } from 'lucide-react';
import { cn } from '@/lib/utils'
import { toast } from '@/hooks/use-toast'
import { formatDate } from '@/lib/utils'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { exportEmailsToCSV, exportEmailsToJSON, downloadCSV, downloadJSON } from '@/lib/export'

interface OutreachEmail {
  id: string
  founderId: string
  subject: string
  body: string
  status: 'DRAFT' | 'SENT' | 'OPENED' | 'REPLIED' | 'MEETING_BOOKED'
  sentAt: string | null
  openedAt: string | null
  repliedAt: string | null
  meetingBookedAt: string | null
  isTest: boolean
  createdAt: string
  updatedAt: string
  founder: {
    id: string
    fullName: string
    role: string
    emailPattern: string | null
    verifiedEmail: string | null
    emailConfidence: number | null
    startup: {
      id: string
      name: string
      sector: string
      stage: string
      locationCity: string
      locationState: string
    }
  }
  matchReasons: string[]
}

const statuses = ['DRAFT', 'SENT', 'OPENED', 'REPLIED', 'MEETING_BOOKED'] as const

export default function OutreachPage() {
  const [emails, setEmails] = useState<OutreachEmail[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban')
  const [isExporting, setIsExporting] = useState(false)
  const [showTestSends, setShowTestSends] = useState(true)
  const [canSendToFounder, setCanSendToFounder] = useState(false)
  const [sendingId, setSendingId] = useState<string | null>(null)

  useEffect(() => {
    loadEmails()
  }, [])

  const loadEmails = async () => {
    try {
      const response = await fetch('/api/emails')
      if (!response.ok) throw new Error('Failed to load emails')
      const data = await response.json()
      setEmails(data.emails || [])
      setCanSendToFounder(Boolean(data.canSendToFounder))
    } catch {
      toast({ title: 'Error', description: 'Failed to load outreach', variant: 'destructive' })
    } finally {
      setIsLoading(false)
    }
  }

  const sendToFounder = async (email: OutreachEmail) => {
    setSendingId(email.id)
    try {
      const response = await fetch('/api/emails/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          founderId: email.founderId,
          subject: email.subject,
          body: email.body,
          confirm: true,
        }),
      })

      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.message || 'Failed to send')

      setEmails(prev => prev.map(e =>
        e.id === email.id ? { ...e, status: 'SENT', sentAt: new Date().toISOString(), isTest: false } : e
      ))
      toast({ title: 'Sent to founder', description: `Delivered to ${payload.recipient}` })
    } catch (error) {
      toast({
        title: 'Send failed',
        description: error instanceof Error ? error.message : 'Failed to send email',
        variant: 'destructive',
      })
    } finally {
      setSendingId(null)
    }
  }

  const updateStatus = async (emailId: string, newStatus: OutreachEmail['status']) => {
    try {
      const response = await fetch(`/api/emails/${emailId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      })

      if (!response.ok) throw new Error('Failed to update')

      setEmails(prev => prev.map(e =>
        e.id === emailId ? { ...e, status: newStatus } : e
      ))
      toast({ title: 'Updated', description: `Status changed to ${newStatus}` })
    } catch {
      toast({ title: 'Error', description: 'Failed to update status', variant: 'destructive' })
    }
  }

  const handleExport = async (format: 'csv' | 'json') => {
    if (emails.length === 0) {
      toast({ title: 'No data', description: 'No emails to export', variant: 'destructive' })
      return
    }

    setIsExporting(true)
    try {
      if (format === 'csv') {
        const csv = exportEmailsToCSV(emails)
        downloadCSV(csv, `outreach-emails-${new Date().toISOString().split('T')[0]}.csv`)
      } else {
        const json = exportEmailsToJSON(emails)
        downloadJSON(json, `outreach-emails-${new Date().toISOString().split('T')[0]}.json`)
      }
      toast({ title: 'Exported', description: `Emails exported as ${format.toUpperCase()}` })
    } catch {
      toast({ title: 'Error', description: 'Failed to export', variant: 'destructive' })
    } finally {
      setIsExporting(false)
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

  const visibleEmails = showTestSends ? emails : emails.filter(e => !e.isTest)

  const groupedEmails = statuses.reduce((acc, status) => {
    acc[status] = visibleEmails.filter(e => e.status === status)
    return acc
  }, {} as Record<string, OutreachEmail[]>)

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
            <h1 className="text-3xl font-bold tracking-tight">Outreach Tracker</h1>
            <p className="text-muted-foreground mt-1">{visibleEmails.length} total emails</p>
          </div>
          <div className="flex items-center gap-2">
            {emails.some(e => e.isTest) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowTestSends(prev => !prev)}
                aria-pressed={showTestSends}
              >
                <FlaskConical className="mr-2 h-4 w-4" />
                {showTestSends ? 'Hide test sends' : 'Show test sends'}
              </Button>
            )}
          <Button variant="outline" size="sm" onClick={() => setViewMode('kanban')} className={viewMode === 'kanban' ? 'bg-primary text-primary-foreground' : ''}>
            <Users className="mr-2 h-4 w-4" /> Kanban
          </Button>
          <Button variant="outline" size="sm" onClick={() => setViewMode('table')} className={viewMode === 'table' ? 'bg-primary text-primary-foreground' : ''}>
            <Mail className="mr-2 h-4 w-4" /> Table
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Download className="mr-2 h-4 w-4" /> Export
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => handleExport('csv')}>
                <FileSpreadsheet className="mr-2 h-4 w-4" />
                Export as CSV
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExport('json')}>
                <FileSpreadsheet className="mr-2 h-4 w-4" />
                Export as JSON
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-5">
          {statuses.map(status => (
            <Card key={status} className="min-h-[400px]">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Badge className="text-xs">{status}</Badge>
                  <span>0</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64 animate-pulse bg-muted/50 rounded" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : viewMode === 'kanban' ? (
        <div className="grid gap-4 md:grid-cols-5 h-[calc(100vh-300px)] overflow-y-auto">
          {statuses.map((status) => (
            <Card key={status} className="flex flex-col min-h-[400px]">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Badge className={cn('text-xs', getStatusColor(status))}>
                      {status}
                    </Badge>
                    <span className="text-sm text-muted-foreground">{groupedEmails[status]?.length || 0}</span>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex-1 overflow-y-auto space-y-3 min-h-[300px]">
                {groupedEmails[status]?.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Mail className="mx-auto h-8 w-8 mb-2 opacity-50" />
                    <p className="text-sm">No emails</p>
                  </div>
                ) : (
                  groupedEmails[status]?.map((email) => (
                    <OutreachCard
                      key={email.id}
                      email={email}
                      onStatusChange={updateStatus}
                      getStatusColor={getStatusColor}
                      canSendToFounder={canSendToFounder}
                      isSending={sendingId === email.id}
                      onSendToFounder={sendToFounder}
                    />
                  ))
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>All Outreach Emails</CardTitle>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" disabled={isExporting}>
                    <Download className="mr-2 h-4 w-4" />
                    {isExporting ? 'Exporting...' : 'Export'}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => handleExport('csv')}>
                    <FileSpreadsheet className="mr-2 h-4 w-4" />
                    Export as CSV
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleExport('json')}>
                    <FileSpreadsheet className="mr-2 h-4 w-4" />
                    Export as JSON
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b text-left text-sm text-muted-foreground">
                    <th className="pb-3 pr-4">Founder</th>
                    <th className="pb-3 pr-4">Company</th>
                    <th className="pb-3 pr-4">Subject</th>
                    <th className="pb-3 pr-4">Status</th>
                    <th className="pb-3 pr-4">Sent</th>
                    <th className="pb-3 pr-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleEmails.map((email) => (
                    <tr key={email.id} className="border-b last:border-0">
                      <td className="py-4 pr-4">
                        <div className="flex items-center gap-3">
                          <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold text-primary">
                            {email.founder.fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                          </div>
                          <div>
                            <p className="font-medium">{email.founder.fullName}</p>
                            <p className="text-sm text-muted-foreground">{email.founder.role}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 pr-4">
                        <div>
                          <p className="font-medium">{email.founder.startup.name}</p>
                          <p className="text-sm text-muted-foreground">{email.founder.startup.sector}</p>
                        </div>
                      </td>
                      <td className="py-4 pr-4 max-w-xs truncate">{email.subject}</td>
                      <td className="py-4 pr-4">
                        <div className="flex items-center gap-1.5">
                          <Badge className={cn('text-xs', getStatusColor(email.status))}>
                            {email.status}
                          </Badge>
                          {email.isTest && (
                            <Badge variant="outline" className="text-xs gap-1 border-dashed">
                              <FlaskConical className="h-3 w-3" aria-hidden="true" />
                              Test
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="py-4 pr-4 text-sm text-muted-foreground">
                        {email.sentAt ? formatDate(email.sentAt) : '—'}
                      </td>
                      <td className="py-4 pr-4">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => updateStatus(email.id, 'SENT')}>
                              Mark as Sent
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => updateStatus(email.id, 'OPENED')}>
                              Mark as Opened
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => updateStatus(email.id, 'REPLIED')}>
                              Mark as Replied
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => updateStatus(email.id, 'MEETING_BOOKED')}>
                              Meeting Booked
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function OutreachCard({
  email,
  onStatusChange,
  getStatusColor,
  canSendToFounder,
  isSending,
  onSendToFounder,
}: {
  email: OutreachEmail
  onStatusChange: (id: string, status: OutreachEmail['status']) => void
  getStatusColor: (status: string) => string
  canSendToFounder: boolean
  isSending: boolean
  onSendToFounder: (email: OutreachEmail) => void
}) {
  return (
    <div className="p-3 bg-muted/30 rounded-lg border hover:bg-muted/50 transition-colors">
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold text-primary">
            {email.founder.fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
          </div>
          <div className="min-w-0">
            <p className="font-medium truncate">{email.founder.fullName}</p>
            <p className="text-xs text-muted-foreground truncate">{email.founder.startup.name}</p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {email.isTest && (
            <Badge variant="outline" className="text-xs gap-1 border-dashed">
              <FlaskConical className="h-3 w-3" aria-hidden="true" />
              Test
            </Badge>
          )}
          <Badge className={cn('text-xs shrink-0', getStatusColor(email.status))}>
            {email.status}
          </Badge>
        </div>
      </div>
      <p className="text-sm truncate text-muted-foreground mb-2">{email.subject}</p>
      {canSendToFounder && email.status !== 'SENT' && email.status !== 'OPENED' && (
        <Button
          size="sm"
          className="w-full mb-2"
          onClick={() => onSendToFounder(email)}
          disabled={isSending}
        >
          <Send className="mr-2 h-3 w-3" />
          {isSending ? 'Sending...' : 'Send to founder'}
        </Button>
      )}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{email.sentAt ? formatDate(email.sentAt) : 'Draft'}</span>
        <select
          value={email.status}
          onChange={e => onStatusChange(email.id, e.target.value as OutreachEmail['status'])}
          className="px-2 py-1 text-xs border border-input rounded bg-background"
        >
          {['DRAFT', 'SENT', 'OPENED', 'REPLIED', 'MEETING_BOOKED'].map(s => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>
    </div>
  )
}
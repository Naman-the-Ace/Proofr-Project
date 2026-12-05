'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Link } from 'next/link'
import { ChevronRight, Target, Users, Filter, Loader2, Building2, MapPin, Briefcase } from 'lucide-react'
import { cn } from '@/lib/utils'
import { toast } from '@/hooks/use-toast'

interface Match {
  founderId: string
  score: number
  reasons: string[]
  rank: number
  founder: {
    id: string
    fullName: string
    role: string
    emailPattern: string | null
    verifiedEmail: string | null
    emailConfidence: number | null
    education: string[]
    previousCompanies: string[]
    skills: string[]
    interests: string[]
    hometown: string | null
    startup: {
      id: string
      name: string
      domain: string
      sector: string
      stage: string
      locationCity: string
      locationState: string
      logoUrl: string | null
    }
  }
}

export default function MatchesPage() {
  const [matches, setMatches] = useState<Match[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [filters, setFilters] = useState({
    sector: '',
    location: '',
    minScore: 0,
  })

  useEffect(() => {
    loadMatches()
  }, [])

  const loadMatches = async () => {
    try {
      const params = new URLSearchParams()
      if (filters.sector) params.append('sector', filters.sector)
      if (filters.location) params.append('location', filters.location)
      if (filters.minScore) params.append('minScore', filters.minScore.toString())

      const response = await fetch(`/api/matches?${params}`)
      if (!response.ok) throw new Error('Failed to load matches')
      const data = await response.json()
      setMatches(data.matches || [])
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to load matches', variant: 'destructive' })
    } finally {
      setIsLoading(false)
    }
  }

  const filteredMatches = matches.filter(m => {
    if (filters.sector && m.founder.startup.sector !== filters.sector) return false
    if (filters.location && !m.founder.startup.locationCity.toLowerCase().includes(filters.location.toLowerCase())) return false
    if (filters.minScore && m.score < filters.minScore) return false
    return true
  })

  const sectors = [...new Set(matches.map(m => m.founder.startup.sector))].sort()
  const locations = [...new Set(matches.map(m => m.founder.startup.locationCity))].sort()

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Founder Matches</h1>
          <p className="text-muted-foreground mt-1">{filteredMatches.length} founders ranked by relevance</p>
        </div>
        <Button variant="outline" onClick={() => loadMatches()}>
          <Loader2 className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </div>

      {/* Filters */}
      <Card className="mb-6">
        <CardContent className="pt-4">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm font-medium">
              <Filter className="h-4 w-4" />
              Filters:
            </label>
            <Select value={filters.sector} onValueChange={v => setFilters(prev => ({ ...prev, sector: v }))}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="All sectors" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">All sectors</SelectItem>
                {sectors.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filters.location} onValueChange={v => setFilters(prev => ({ ...prev, location: v }))}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="All locations" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">All locations</SelectItem>
                {locations.map(l => <SelectItem key={l} value={l}>{l}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filters.minScore.toString()} onValueChange={v => setFilters(prev => ({ ...prev, minScore: parseFloat(v) }))}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Min score" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Any score</SelectItem>
                <SelectItem value="0.5">50%+</SelectItem>
                <SelectItem value="0.7">70%+</SelectItem>
                <SelectItem value="0.85">85%+</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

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
                    <div className="h-3 w-1/3 bg-muted rounded" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : filteredMatches.length === 0 ? (
        <Card className="text-center py-12">
          <CardContent>
            <Users className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-medium mb-2">No matches found</h3>
            <p className="text-muted-foreground mb-4">Try adjusting your filters or complete your profile for better matches</p>
            <Button variant="outline" onClick={() => setFilters({ sector: '', location: '', minScore: 0 })}>
              Clear Filters
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredMatches.map((match) => (
            <MatchCard key={match.founderId} match={match} />
          ))}
        </div>
      )}
    </div>
  )
}

function MatchCard({ match }: { match: Match }) {
  const { founder, score, reasons, rank } = match
  const { startup } = founder

  const getStageColor = (stage: string) => {
    const colors: Record<string, string> = {
      'Pre-Seed': 'bg-gray-100 text-gray-700',
      'Seed': 'bg-green-100 text-green-700',
      'Series A': 'bg-blue-100 text-blue-700',
      'Series B': 'bg-purple-100 text-purple-700',
      'Series C': 'bg-indigo-100 text-indigo-700',
      'Unicorn': 'bg-yellow-100 text-yellow-700',
      'Bootstrapped': 'bg-gray-100 text-gray-700',
    }
    return colors[stage] || 'bg-gray-100 text-gray-700'
  }

  return (
    <Card className="relative overflow-hidden transition-shadow hover:shadow-lg">
      <div className="absolute top-3 right-3">
        <Badge variant="secondary" className="text-xs">
          #{rank}
        </Badge>
      </div>
      <CardHeader className="pb-2">
        <div className="flex items-start gap-4">
          <div className="relative">
            <Avatar className="h-14 w-14">
              <AvatarFallback className="text-lg font-bold">
                {founder.fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
              </AvatarFallback>
            </Avatar>
            {founder.emailConfidence && founder.emailConfidence > 70 && (
              <Badge className="absolute -bottom-1 -right-1 bg-green-100 text-green-700 text-xs">
                Verified Email
              </Badge>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <Link href={`/dashboard/profile/${founder.id}`} className="font-semibold text-lg hover:text-primary">
                {founder.fullName}
              </Link>
              <Badge variant="outline" className="text-xs">{founder.role}</Badge>
            </div>
            <div className="flex items-center gap-1 text-sm text-muted-foreground">
              <Building2 className="h-3 w-3" />
              <Link href={`/dashboard/profile/${founder.id}`} className="font-medium hover:text-primary">
                {startup.name}
              </Link>
            </div>
            <div className="flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin className="h-3 w-3" />
              <span>{startup.locationCity}, {startup.locationState}</span>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 pt-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-primary" />
            <span className="font-semibold text-lg text-primary">{Math.round(score * 100)}%</span>
            <span className="text-sm text-muted-foreground">Match</span>
          </div>
          <Badge variant={getStageColor(startup.stage).includes('yellow') ? 'secondary' : 'outline'} className="text-xs">
            {startup.stage}
          </Badge>
        </div>

        {reasons.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {reasons.slice(0, 3).map((reason, i) => (
              <Badge key={i} variant="outline" className="text-xs gap-1">
                {reason}
              </Badge>
            ))}
            {reasons.length > 3 && (
              <Badge variant="outline" className="text-xs text-muted-foreground">
                +{reasons.length - 3} more
              </Badge>
            )}
          </div>
        )}

        <Link href={`/dashboard/profile/${founder.id}`}>
          <Button className="w-full" variant="default">
            View Profile & Generate Email
            <ChevronRight className="ml-2 h-4 w-4" />
          </Button>
        </Link>
      </CardContent>
    </Card>
  )
}

// Need to import Select components
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
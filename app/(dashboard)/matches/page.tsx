'use client'

import { useState, useCallback } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import Link from 'next/link'
import { ChevronRight, Target, Users, Filter, Loader2, Building2, MapPin, ArrowDown, X, Download, FileSpreadsheet } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { toast } from '@/hooks/use-toast'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { exportMatchesToCSV, exportMatchesToJSON, downloadCSV, downloadJSON } from '@/lib/export'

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
    linkedinUrl: string | null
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

interface MatchesResponse {
  matches: Match[]
  total: number
  page: number
  pageSize: number
  hasMore: boolean
  availableSectors: string[]
  availableLocations: string[]
  onboardingComplete: boolean
}

interface Filters {
  sector: string
  location: string
  minScore: number
}

const PAGE_SIZE = 20
const ALL_FILTER = '__all__'

class MatchesApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function fetchMatches(filters: Filters, page: number): Promise<MatchesResponse> {
  const params = new URLSearchParams()
  if (filters.sector) params.append('sector', filters.sector)
  if (filters.location) params.append('location', filters.location)
  if (filters.minScore) params.append('minScore', filters.minScore.toString())
  params.append('page', page.toString())
  params.append('pageSize', PAGE_SIZE.toString())

  const response = await fetch(`/api/matches?${params}`)
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}))
    throw new MatchesApiError(
      payload.message || 'Failed to load matches',
      response.status
    )
  }
  return response.json()
}

export default function MatchesPage() {
  const [filters, setFilters] = useState<Filters>({
    sector: '',
    location: '',
    minScore: 0,
  })
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')

  // Infinite query for pagination
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    error,
    refetch,
  } = useInfiniteQuery({
    queryKey: ['matches', filters],
    queryFn: ({ pageParam = 1 }) => fetchMatches(filters, pageParam),
    getNextPageParam: (lastPage) => lastPage.hasMore ? lastPage.page + 1 : undefined,
    initialPageParam: 1,
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 10 * 60 * 1000, // 10 minutes
  })

  // Flatten all pages into single array
  const allMatches = data?.pages.flatMap(page => page.matches) || []
  const totalMatches = data?.pages[0]?.total ?? 0

  // Filter options come from the whole catalogue, not from the filtered page,
  // otherwise narrowing one filter would erase the other options.
  const sectors = data?.pages[0]?.availableSectors || []
  const locations = data?.pages[0]?.availableLocations || []
  const onboardingComplete = data?.pages[0]?.onboardingComplete ?? true

  // Reset to page 1 when filters change
  const handleFilterChange = useCallback((newFilters: Partial<Filters>) => {
    setFilters(prev => ({ ...prev, ...newFilters }))
  }, [])

  const clearFilters = useCallback(() => {
    setFilters({ sector: '', location: '', minScore: 0 })
  }, [])

  const hasActiveFilters = filters.sector || filters.location || filters.minScore > 0
  const [isExporting, setIsExporting] = useState(false)

  const handleExport = async (format: 'csv' | 'json') => {
    if (allMatches.length === 0) {
      toast({ title: 'No data', description: 'No matches to export', variant: 'destructive' })
      return
    }

    setIsExporting(true)
    try {
      if (format === 'csv') {
        const csv = exportMatchesToCSV(allMatches)
        downloadCSV(csv, `founder-matches-${new Date().toISOString().split('T')[0]}.csv`)
      } else {
        const json = exportMatchesToJSON(allMatches)
        downloadJSON(json, `founder-matches-${new Date().toISOString().split('T')[0]}.json`)
      }
      toast({ title: 'Exported', description: `Matches exported as ${format.toUpperCase()}` })
    } catch {
      toast({ title: 'Error', description: 'Failed to export', variant: 'destructive' })
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Founder Matches</h1>
          <p className="text-muted-foreground mt-1">
            {onboardingComplete
              ? `${totalMatches} founders ranked by relevance`
              : 'Add your profile to get a ranked list'}
            {hasActiveFilters && <span className="ml-2 text-primary"> (filtered)</span>}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => refetch()} disabled={isLoading}>
            <Loader2 className={cn('mr-2 h-4 w-4', isLoading && 'animate-spin')} />
            Refresh
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" disabled={isExporting || allMatches.length === 0}>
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
          <Button variant="outline" onClick={() => setViewMode('grid')} className={viewMode === 'grid' ? 'bg-primary text-primary-foreground' : ''}>
            Grid
          </Button>
          <Button variant="outline" onClick={() => setViewMode('list')} className={viewMode === 'list' ? 'bg-primary text-primary-foreground' : ''}>
            List
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="mb-6">
        <CardContent className="pt-4">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm font-medium">
              <Filter className="h-4 w-4" />
              Filters:
            </label>
            
            <Select value={filters.sector || ALL_FILTER} onValueChange={v => handleFilterChange({ sector: v === ALL_FILTER ? '' : v })}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="All sectors" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_FILTER}>All sectors</SelectItem>
                {sectors.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>

            <Select value={filters.location || ALL_FILTER} onValueChange={v => handleFilterChange({ location: v === ALL_FILTER ? '' : v })}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="All locations" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_FILTER}>All locations</SelectItem>
                {locations.map(l => <SelectItem key={l} value={l}>{l}</SelectItem>)}
              </SelectContent>
            </Select>

            <Select value={filters.minScore.toString()} onValueChange={v => handleFilterChange({ minScore: parseFloat(v) })}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Min score" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Any score</SelectItem>
                <SelectItem value="0.3">30%+</SelectItem>
                <SelectItem value="0.5">50%+</SelectItem>
                <SelectItem value="0.7">70%+</SelectItem>
                <SelectItem value="0.85">85%+</SelectItem>
              </SelectContent>
            </Select>

            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X className="mr-2 h-4 w-4" />
                Clear all
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Not onboarded yet: this is a next step, not an error. */}
      {!onboardingComplete && !isLoading && (
        <div className="mb-6 p-6 bg-primary/5 border border-primary/20 rounded-lg">
          <p className="text-lg font-medium">You haven&rsquo;t finished your profile yet</p>
          <p className="text-sm text-muted-foreground mt-1">
            Upload your resume and we&rsquo;ll score you against every founder in the directory —
            shared college, previous company, city, skills and interests.
          </p>
          <div className="flex flex-wrap gap-2 mt-4">
            <Button asChild size="sm">
              <Link href="/onboarding/upload">Upload Resume</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/onboarding/details">Fill in manually</Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href="/onboarding">See all steps</Link>
            </Button>
          </div>
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="mb-6 p-4 bg-destructive/10 border border-destructive/20 rounded-lg">
          {error instanceof MatchesApiError && error.status === 404 ? (
            <>
              <p className="text-destructive font-medium">You haven&rsquo;t finished your profile yet</p>
              <p className="text-sm text-muted-foreground mt-1">
                Upload your resume so we can score you against every founder in the directory.
              </p>
              <div className="flex gap-2 mt-3">
                <Button asChild size="sm">
                  <Link href="/onboarding/upload">Upload Resume</Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link href="/onboarding/details">Fill in manually</Link>
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-destructive">Failed to load matches. Please try again.</p>
              <Button variant="outline" size="sm" onClick={() => refetch()} className="mt-2">
                Retry
              </Button>
            </>
          )}
        </div>
      )}

      {/* Loading skeleton */}
      {isLoading && allMatches.length === 0 ? (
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
      ) : allMatches.length === 0 ? (
        <Card className="text-center py-12">
          <CardContent>
            <Users className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-medium mb-2">No matches found</h3>
            <p className="text-muted-foreground mb-4">
              {hasActiveFilters 
                ? 'Try adjusting your filters or complete your profile for better matches' 
                : 'Complete your profile to get matched with relevant founders'}
            </p>
            {hasActiveFilters ? (
              <Button variant="outline" onClick={clearFilters} className="mt-2">
                Clear Filters
              </Button>
            ) : (
              <Button asChild className="mt-2">
                <Link href="/onboarding/upload">Complete your profile</Link>
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Results */}
          <div className={cn(
            viewMode === 'grid' 
              ? 'grid gap-4 md:grid-cols-2 lg:grid-cols-3' 
              : 'space-y-4'
          )}>
            {allMatches.map((match) => (
              <MatchCard key={match.founderId} match={match} viewMode={viewMode} />
            ))}
          </div>

          {/* Load more */}
          {hasNextPage && (
            <div className="mt-8 text-center">
              <Button 
                onClick={() => fetchNextPage()} 
                disabled={isFetchingNextPage}
                className="w-full md:w-auto"
              >
                {isFetchingNextPage ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Loading more...
                  </>
                ) : (
                  <>
                    Load more matches
                    <ArrowDown className="ml-2 h-4 w-4" />
                  </>
                )}
              </Button>
            </div>
          )}

          {/* End of results */}
          {!hasNextPage && allMatches.length > 0 && (
            <div className="mt-8 text-center text-muted-foreground">
              <p>You&rsquo;ve seen all {totalMatches} matches</p>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function MatchCard({ match, viewMode }: { match: Match; viewMode: 'grid' | 'list' }) {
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

  const cardContent = (
    <>
      {viewMode === 'grid' && (
        <div className="absolute top-3 right-3">
          <Badge variant="secondary" className="text-xs">#{rank}</Badge>
        </div>
      )}
      <CardHeader className={cn('pb-2', viewMode === 'list' ? 'pb-4' : 'pb-2')}>
        <div className={cn('flex items-start gap-4', viewMode === 'list' ? 'flex-row' : 'flex-row')}>
          <div className="relative flex-shrink-0">
            <Avatar className={cn('h-14 w-14', viewMode === 'list' ? 'h-12 w-12' : 'h-14 w-14')}>
              <AvatarFallback className={cn('text-lg font-bold', viewMode === 'list' ? 'text-base' : 'text-lg')}>
                {founder.fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
              </AvatarFallback>
            </Avatar>
            {founder.verifiedEmail && (
              <Badge className="absolute -bottom-1 -right-1 bg-green-100 text-green-700 text-xs">
                Verified Email
              </Badge>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <Link href={`/profile/${founder.id}`} className="font-semibold text-lg hover:text-primary">
                {founder.fullName}
              </Link>
              <Badge variant="outline" className="text-xs">{founder.role}</Badge>
            </div>
            <div className="flex items-center gap-1 text-sm text-muted-foreground">
              <Building2 className="h-3 w-3" />
              <Link href={`/profile/${founder.id}`} className="font-medium hover:text-primary">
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
      <CardContent className={cn('space-y-3 pt-0', viewMode === 'list' ? 'pt-0' : 'pt-0')}>
        <div className={cn('flex items-center justify-between', viewMode === 'list' ? 'flex-row' : 'flex-row')}>
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-primary" />
            <span className="font-semibold text-lg text-primary">{Math.round(score * 100)}%</span>
            <span className="text-sm text-muted-foreground">Match</span>
          </div>
          <Badge variant={getStageColor(startup.stage).includes('yellow') ? 'secondary' : 'outline'} className="text-xs shrink-0">
            {startup.stage}
          </Badge>
        </div>

        {reasons.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {reasons.slice(0, 4).map((reason, i) => (
              <Badge key={i} variant="outline" className="text-xs gap-1">
                {reason}
              </Badge>
            ))}
            {reasons.length > 4 && (
              <Badge variant="outline" className="text-xs text-muted-foreground">
                +{reasons.length - 4} more
              </Badge>
            )}
          </div>
        )}

        <Link href={`/profile/${founder.id}`}>
          <Button className="w-full" variant="default" size={viewMode === 'list' ? 'sm' : 'default'}>
            View Profile & Generate Email
            <ChevronRight className="ml-2 h-4 w-4" />
          </Button>
        </Link>
      </CardContent>
    </>
  )

  if (viewMode === 'list') {
    return (
      <Card className="relative overflow-hidden transition-shadow hover:shadow-lg">
        {cardContent}
      </Card>
    )
  }

  return (
    <Card className="relative overflow-hidden transition-shadow hover:shadow-lg">
      {cardContent}
    </Card>
  )
}
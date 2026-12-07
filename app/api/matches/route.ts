import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { calculateMatches } from '@/lib/matching'
import { jsonSafe } from '@/lib/json'
import type { Prisma } from '@prisma/client'

export const dynamic = 'force-dynamic'

const PAGE_SIZE = 20
const MAX_PAGE_SIZE = 100

export async function GET(request: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return Response.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const sector = searchParams.get('sector')?.trim() || ''
    const location = searchParams.get('location')?.trim() || ''
    const rawMinScore = parseFloat(searchParams.get('minScore') || '0')
    const minScore = Number.isFinite(rawMinScore) ? Math.max(0, rawMinScore) : 0
    const rawPage = parseInt(searchParams.get('page') || '1', 10)
    const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1
    const rawPageSize = parseInt(searchParams.get('pageSize') || PAGE_SIZE.toString(), 10)
    const pageSize = Number.isFinite(rawPageSize)
      ? Math.min(MAX_PAGE_SIZE, Math.max(1, rawPageSize))
      : PAGE_SIZE

    const userProfile = await prisma.userProfile.findUnique({
      where: { userId: session.user.id },
    })

    // The filter options are cheap and useful even before onboarding, so
    // they are always returned.
    const startups = await prisma.startup.findMany({
      select: { sector: true, locationCity: true },
    })
    const availableSectors = Array.from(new Set(startups.map(s => s.sector))).sort()
    const availableLocations = Array.from(new Set(startups.map(s => s.locationCity))).sort()

    // A candidate who has not finished onboarding is a normal state, not an
    // error. Answering 404 here would put a red entry in the browser console
    // for every new user, so the empty result is returned as a valid payload
    // that says why it is empty.
    if (!userProfile) {
      return Response.json(jsonSafe({
        matches: [],
        total: 0,
        page,
        pageSize,
        hasMore: false,
        availableSectors,
        availableLocations,
        onboardingComplete: false,
      }))
    }

    // Score the whole catalogue before paginating. Paginating first would
    // permanently hide every founder outside the first page from the user.
    const allFounders = await prisma.founder.findMany({
      include: { startup: true },
    })

    const scored = calculateMatches(userProfile, allFounders)

    // Drop matches that no longer apply (profile changed, founder no longer
    // scores above zero) so stale rows never resurface in the list.
    const scoredFounderIds = new Set(scored.map(m => m.founderId))
    const existingMatches = await prisma.match.findMany({
      where: { userId: session.user.id },
      select: { id: true, founderId: true },
    })
    const staleIds = existingMatches
      .filter(m => !scoredFounderIds.has(m.founderId))
      .map(m => m.id)

    if (staleIds.length > 0) {
      await prisma.match.deleteMany({ where: { id: { in: staleIds } } })
    }

    // Upsert every scored match so scores and the global rank stay correct
    // after the profile is edited.
    if (scored.length > 0) {
      await prisma.$transaction(
        scored.map(m =>
          prisma.match.upsert({
            where: {
              userId_founderId: {
                userId: session.user.id,
                founderId: m.founderId,
              },
            },
            update: { score: m.score, reasons: m.reasons, rank: m.rank },
            create: {
              userId: session.user.id,
              founderId: m.founderId,
              score: m.score,
              reasons: m.reasons,
              rank: m.rank,
            },
          })
        )
      )
    }

    // Apply the requested filters to the persisted matches.
    const matchWhere: Prisma.MatchWhereInput = { userId: session.user.id }

    if (sector) {
      matchWhere.founder = { ...(matchWhere.founder as object), startup: { sector } }
    }
    if (location) {
      matchWhere.founder = {
        ...(matchWhere.founder as object),
        startup: {
          ...(sector ? { sector } : {}),
          locationCity: { contains: location, mode: 'insensitive' },
        },
      }
    }
    if (minScore > 0) {
      matchWhere.score = { gte: minScore }
    }

    const [allMatches, totalMatches] = await Promise.all([
      prisma.match.findMany({
        where: matchWhere,
        include: {
          founder: {
            include: { startup: true },
          },
        },
        orderBy: [{ rank: 'asc' }, { score: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.match.count({ where: matchWhere }),
    ])

    return Response.json(jsonSafe({
      matches: allMatches.map(m => ({
        ...m,
        founder: {
          ...m.founder,
          startup: m.founder.startup,
        },
      })),
      total: totalMatches,
      page,
      pageSize,
      hasMore: page * pageSize < totalMatches,
      availableSectors,
      availableLocations,
      onboardingComplete: true,
    }))
  } catch (error) {
    console.error('Matches error:', error)
    return Response.json({ message: 'Failed to load matches' }, { status: 500 })
  }
}

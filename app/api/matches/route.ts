import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { calculateMatches } from '@/lib/matching'
import { jsonSafe } from '@/lib/json'
import type { Prisma } from '@prisma/client'

export const dynamic = 'force-dynamic'

const PAGE_SIZE = 20

export async function GET(request: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return Response.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const sector = searchParams.get('sector')
    const location = searchParams.get('location')
    const minScore = parseFloat(searchParams.get('minScore') || '0')
    const page = parseInt(searchParams.get('page') || '1')
    const pageSize = parseInt(searchParams.get('pageSize') || PAGE_SIZE.toString())

    // Get user profile
    const userProfile = await prisma.userProfile.findUnique({
      where: { userId: session.user.id },
    })

    if (!userProfile) {
      return Response.json({ message: 'Profile not found. Complete onboarding first.' }, { status: 404 })
    }

    // Build founder query
    const where: Prisma.FounderWhereInput = {}
    if (sector || location) {
      where.startup = {
        ...(sector ? { sector } : {}),
        ...(location ? { locationCity: { contains: location, mode: 'insensitive' } } : {}),
      }
    }

    // Get founders with pagination
    const founders = await prisma.founder.findMany({
      where,
      include: { startup: true },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    })

    // Calculate matches
    const matches = calculateMatches(userProfile, founders)

    // Filter by min score
    const filteredMatches = matches.filter(m => m.score >= minScore)

    // Get existing matches to avoid duplicates
    const existingMatches = await prisma.match.findMany({
      where: { userId: session.user.id },
      select: { founderId: true },
    })
    const existingFounderIds = new Set(existingMatches.map(m => m.founderId))

    // Save new matches
    const newMatches = filteredMatches.filter(m => !existingFounderIds.has(m.founderId))
    if (newMatches.length > 0) {
      await prisma.match.createMany({
        data: newMatches.map(m => ({
          userId: session.user.id!,
          founderId: m.founderId,
          score: m.score,
          reasons: m.reasons,
          rank: m.rank,
        })),
        skipDuplicates: true,
      })
    }

    // Return paginated matches with founder data
    const allMatches = await prisma.match.findMany({
      where: { userId: session.user.id },
      include: {
        founder: {
          include: { startup: true },
        },
      },
      orderBy: { rank: 'asc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    })

    const totalMatches = await prisma.match.count({ where: { userId: session.user.id } })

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
    }))
  } catch (error) {
    console.error('Matches error:', error)
    return Response.json({ message: 'Failed to load matches' }, { status: 500 })
  }
}

import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { calculateMatches } from '@/lib/matching'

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

    // Get user profile
    const userProfile = await prisma.userProfile.findUnique({
      where: { userId: session.user.id },
    })

    if (!userProfile) {
      return Response.json({ message: 'Profile not found. Complete onboarding first.' }, { status: 404 })
    }

    // Build founder query
    const where: any = {}
    if (sector) {
      where.startup = { sector }
    }
    if (location) {
      where.startup = {
        ...where.startup,
        locationCity: { contains: location, mode: 'insensitive' },
      }
    }

    const founders = await prisma.founder.findMany({
      where,
      include: {
        startup: true,
      },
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

    // Return all matches with founder data
    const allMatches = await prisma.match.findMany({
      where: { userId: session.user.id },
      include: {
        founder: {
          include: {
            startup: true,
          },
        },
      },
      orderBy: { rank: 'asc' },
    })

    return Response.json({
      matches: allMatches.map(m => ({
        ...m,
        founder: {
          ...m.founder,
          startup: m.founder.startup,
        },
      })),
    })
  } catch (error) {
    console.error('Matches error:', error)
    return Response.json({ message: 'Failed to load matches' }, { status: 500 })
  }
}
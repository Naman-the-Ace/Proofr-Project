import { PrismaClient } from '@prisma/client'
import * as fs from 'fs'
import * as path from 'path'

const prisma = new PrismaClient()

function parseCSV(text: string): string[] {
  const lines = text.trim().split('\n')
  const headers = lines[0].split(',').map(h => h.trim())
  const domainIndex = headers.indexOf('domain')
  const domains: string[] = []

  for (let i = 1; i < lines.length; i++) {
    const values: string[] = []
    let current = ''
    let inQuotes = false

    for (let j = 0; j < lines[i].length; j++) {
      const char = lines[i][j]
      if (char === '"') inQuotes = !inQuotes
      else if (char === ',' && !inQuotes) {
        values.push(current.trim())
        current = ''
      } else current += char
    }
    values.push(current.trim())

    if (values.length !== headers.length) continue
    domains.push(values[domainIndex])
  }

  return domains
}

/**
 * The seed only upserts, so a company removed from the CSV would otherwise
 * stay in the database forever. This deletes anything the CSV no longer
 * lists, so the database always matches the dataset that is published.
 */
async function main() {
  const csvPath = path.join(__dirname, '..', 'scripts', 'startups.csv')
  const domains = parseCSV(fs.readFileSync(csvPath, 'utf-8'))
  const keep = new Set(domains)

  const startups = await prisma.startup.findMany({
    select: { id: true, name: true, domain: true },
  })
  const stale = startups.filter(startup => !keep.has(startup.domain))

  for (const startup of stale) {
    await prisma.startup.delete({ where: { id: startup.id } })
    console.log(`removed stale startup: ${startup.name} (${startup.domain})`)
  }

  console.log(`\nkept ${startups.length - stale.length}, removed ${stale.length}`)
  await prisma.$disconnect()
}

main()
  .catch(async error => {
    console.error(error)
    await prisma.$disconnect()
    process.exit(1)
  })

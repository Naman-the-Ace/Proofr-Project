import { PrismaClient } from '@prisma/client'
import * as fs from 'fs'
import * as path from 'path'

const prisma = new PrismaClient()

interface StartupCSV {
  name: string
  domain: string
  sector: string
  sub_sector: string
  stage: string
  location_city: string
  location_state: string
  employee_count: string
  funding_total_usd: string
  last_funding_date: string
  description: string
  founder_name: string
  founder_role: string
  founder_linkedin: string
  founder_email_pattern: string
  founder_education: string
  founder_previous_companies: string
  founder_skills: string
  founder_interests: string
  founder_hometown: string
  source_url: string
  last_checked: string
}

function parseCSV(csv: string): StartupCSV[] {
  const lines = csv.trim().split('\n')
  const headers = lines[0].split(',').map(h => h.trim())
  const results: StartupCSV[] = []

  for (let i = 1; i < lines.length; i++) {
    const values: string[] = []
    let current = ''
    let inQuotes = false
    
    for (let j = 0; j < lines[i].length; j++) {
      const char = lines[i][j]
      if (char === '"') {
        inQuotes = !inQuotes
      } else if (char === ',' && !inQuotes) {
        values.push(current.trim())
        current = ''
      } else {
        current += char
      }
    }
    values.push(current.trim())
    
    if (values.length === headers.length) {
      const row: any = {}
      headers.forEach((h, idx) => { row[h] = values[idx] })
      results.push(row as StartupCSV)
    }
  }
  return results
}

function parseArray(str: string): string[] {
  if (!str) return []
  return str.split(';').map(s => s.trim()).filter(Boolean)
}

function parseFunding(str: string): bigint | null {
  if (!str || !str.trim()) return null
  return BigInt(str.trim())
}

async function main() {
  console.log('🌱 Starting database seed...')
  
  const csvPath = path.join(__dirname, '../scripts/startups.csv')
  
  if (!fs.existsSync(csvPath)) {
    console.log('⚠️  CSV file not found at:', csvPath)
    console.log('Creating sample data instead...')
    await seedSampleData()
    return
  }
  
  const csvContent = fs.readFileSync(csvPath, 'utf-8')
  const startups = parseCSV(csvContent)
  
  console.log(`📊 Found ${startups.length} startups in CSV`)

  const seenDomains = new Set<string>()

  for (const s of startups) {
    if (seenDomains.has(s.domain)) {
      console.warn(`⚠️  Skipping duplicate domain: ${s.domain} (${s.name})`)
      continue
    }
    seenDomains.add(s.domain)

    try {
      const startup = await prisma.startup.upsert({
        where: { domain: s.domain },
        update: {
          name: s.name,
          sector: s.sector,
          subSector: s.sub_sector || null,
          stage: s.stage,
          locationCity: s.location_city,
          locationState: s.location_state,
          employeeCount: parseInt(s.employee_count) || null,
          fundingTotalUsd: parseFunding(s.funding_total_usd),
          lastFundingDate: s.last_funding_date ? new Date(s.last_funding_date) : null,
          description: s.description,
          tags: [s.sector, s.sub_sector, s.stage].filter(Boolean),
          sourceUrl: s.source_url || null,
          lastChecked: s.last_checked ? new Date(s.last_checked) : null,
        },
        create: {
          name: s.name,
          domain: s.domain,
          website: `https://${s.domain}`,
          sector: s.sector,
          subSector: s.sub_sector || null,
          stage: s.stage,
          locationCity: s.location_city,
          locationState: s.location_state,
          employeeCount: parseInt(s.employee_count) || null,
          fundingTotalUsd: parseFunding(s.funding_total_usd),
          lastFundingDate: s.last_funding_date ? new Date(s.last_funding_date) : null,
          description: s.description,
          tags: [s.sector, s.sub_sector, s.stage].filter(Boolean),
          sourceUrl: s.source_url || null,
          lastChecked: s.last_checked ? new Date(s.last_checked) : null,
        },
      })
      
      await prisma.founder.upsert({
        where: { 
          id: `founder-${startup.id}` 
        },
        update: {
          startupId: startup.id,
          fullName: s.founder_name,
          role: s.founder_role,
          linkedinUrl: s.founder_linkedin || null,
          emailPattern: s.founder_email_pattern || null,
          verifiedEmail: null,
          emailConfidence: null,
          emailDeliverable: false,
          emailMethod: 'pattern',
          sourceUrl: s.founder_linkedin || s.source_url || null,
          lastChecked: s.last_checked ? new Date(s.last_checked) : null,
          education: parseArray(s.founder_education),
          previousCompanies: parseArray(s.founder_previous_companies),
          skills: parseArray(s.founder_skills),
          interests: parseArray(s.founder_interests),
          hometown: s.founder_hometown || null,
        },
        create: {
          id: `founder-${startup.id}`,
          startupId: startup.id,
          fullName: s.founder_name,
          role: s.founder_role,
          linkedinUrl: s.founder_linkedin || null,
          emailPattern: s.founder_email_pattern || null,
          verifiedEmail: null,
          emailConfidence: null,
          emailDeliverable: false,
          emailMethod: 'pattern',
          sourceUrl: s.founder_linkedin || s.source_url || null,
          lastChecked: s.last_checked ? new Date(s.last_checked) : null,
          education: parseArray(s.founder_education),
          previousCompanies: parseArray(s.founder_previous_companies),
          skills: parseArray(s.founder_skills),
          interests: parseArray(s.founder_interests),
          hometown: s.founder_hometown || null,
        },
      })
      
      console.log(`✅ Seeded: ${s.name} (${s.founder_name})`)
    } catch (error) {
      console.error(`❌ Error seeding ${s.name}:`, error)
    }
  }
  
  const count = await prisma.startup.count()
  console.log(`🎉 Seed complete! Total startups: ${count}`)
}

async function seedSampleData() {
  const sampleStartups = [
    {
      name: 'Razorpay',
      domain: 'razorpay.com',
      website: 'https://razorpay.com',
      sector: 'Fintech',
      subSector: 'Payments',
      stage: 'Unicorn',
      locationCity: 'Bengaluru',
      locationState: 'Karnataka',
      employeeCount: 1000,
      fundingTotalUsd: BigInt(750000000),
      lastFundingDate: new Date('2023-08-01'),
      description: 'Payment gateway for India',
      tags: ['Fintech', 'Payments', 'Unicorn'],
      founder: {
        fullName: 'Harshil Mathur',
        role: 'CEO',
        linkedinUrl: 'https://linkedin.com/in/harshilmathur',
        emailPattern: 'harshil@razorpay.com',
        verifiedEmail: null,
        emailConfidence: null,
        education: ['IIT Roorkee'],
        previousCompanies: ['Y Combinator'],
        skills: ['Payments', 'FinTech', 'Scaling'],
        interests: ['Fintech', 'Angel Investing'],
        hometown: 'Mumbai',
      }
    },
    {
      name: 'Cred',
      domain: 'cred.club',
      website: 'https://cred.club',
      sector: 'Fintech',
      subSector: 'Consumer Finance',
      stage: 'Unicorn',
      locationCity: 'Bengaluru',
      locationState: 'Karnataka',
      employeeCount: 500,
      fundingTotalUsd: BigInt(800000000),
      lastFundingDate: new Date('2023-04-01'),
      description: 'Credit card bill pay & rewards',
      tags: ['Fintech', 'Consumer Finance', 'Unicorn'],
      founder: {
        fullName: 'Kunal Shah',
        role: 'Founder',
        linkedinUrl: 'https://linkedin.com/in/kunalshah',
        emailPattern: 'kunal@cred.club',
        verifiedEmail: null,
        emailConfidence: null,
        education: ['Wilson College'],
        previousCompanies: ['FreeCharge'],
        skills: ['Consumer', 'FinTech', 'Product'],
        interests: ['Philosophy', 'Investing'],
        hometown: 'Mumbai',
      }
    },
    {
      name: 'Zepto',
      domain: 'zepto.co.in',
      website: 'https://zepto.co.in',
      sector: 'Quick Commerce',
      subSector: 'Grocery',
      stage: 'Unicorn',
      locationCity: 'Mumbai',
      locationState: 'Maharashtra',
      employeeCount: 800,
      fundingTotalUsd: BigInt(1400000000),
      lastFundingDate: new Date('2023-08-01'),
      description: '10-min grocery delivery',
      tags: ['Quick Commerce', 'Grocery', 'Unicorn'],
      founder: {
        fullName: 'Aadit Palicha',
        role: 'Co-Founder',
        linkedinUrl: 'https://linkedin.com/in/aaditpalicha',
        emailPattern: 'aadit@zepto.co.in',
        verifiedEmail: null,
        emailConfidence: null,
        education: ['Stanford University'],
        previousCompanies: ['Y Combinator'],
        skills: ['Logistics', 'E-commerce', 'Scaling'],
        interests: ['Quick Commerce', 'Startups'],
        hometown: 'Mumbai',
      }
    },
    {
      name: 'Meesho',
      domain: 'meesho.com',
      website: 'https://meesho.com',
      sector: 'Social Commerce',
      subSector: 'Reselling',
      stage: 'Unicorn',
      locationCity: 'Bengaluru',
      locationState: 'Karnataka',
      employeeCount: 2000,
      fundingTotalUsd: BigInt(1200000000),
      lastFundingDate: new Date('2022-09-01'),
      description: 'Reselling platform for small businesses',
      tags: ['Social Commerce', 'Reselling', 'Unicorn'],
      founder: {
        fullName: 'Vidit Aatrey',
        role: 'CEO',
        linkedinUrl: 'https://linkedin.com/in/viditaatrey',
        emailPattern: 'vidit@meesho.com',
        verifiedEmail: null,
        emailConfidence: null,
        education: ['IIT Delhi'],
        previousCompanies: ['Y Combinator'],
        skills: ['E-commerce', 'Social', 'Scaling'],
        interests: ['Consumer', 'Investing'],
        hometown: 'Delhi',
      }
    },
    {
      name: 'PhysicsWallah',
      domain: 'pw.live',
      website: 'https://pw.live',
      sector: 'Edtech',
      subSector: 'Test Prep',
      stage: 'Unicorn',
      locationCity: 'Noida',
      locationState: 'Uttar Pradesh',
      employeeCount: 1500,
      fundingTotalUsd: BigInt(200000000),
      lastFundingDate: new Date('2022-06-01'),
      description: 'Affordable JEE/NEET prep',
      tags: ['Edtech', 'Test Prep', 'Unicorn'],
      founder: {
        fullName: 'Alakh Pandey',
        role: 'Founder',
        linkedinUrl: 'https://linkedin.com/in/alakhpandey',
        emailPattern: 'alakh@pw.live',
        verifiedEmail: null,
        emailConfidence: null,
        education: ['HBTU Kanpur'],
        previousCompanies: [],
        skills: ['Physics', 'Teaching', 'EdTech'],
        interests: ['Education', 'YouTube'],
        hometown: 'Prayagraj',
      }
    },
    {
      name: 'Zerodha',
      domain: 'zerodha.com',
      website: 'https://zerodha.com',
      sector: 'Fintech',
      subSector: 'Brokerage',
      stage: 'Bootstrapped',
      locationCity: 'Bengaluru',
      locationState: 'Karnataka',
      employeeCount: 1200,
      fundingTotalUsd: BigInt(0),
      lastFundingDate: null,
      description: 'Zero-commission stock broker',
      tags: ['Fintech', 'Brokerage', 'Bootstrapped'],
      founder: {
        fullName: 'Nithin Kamath',
        role: 'CEO',
        linkedinUrl: 'https://linkedin.com/in/nithinkamath',
        emailPattern: 'nithin@zerodha.com',
        verifiedEmail: null,
        emailConfidence: null,
        education: ['Bangalore University'],
        previousCompanies: [],
        skills: ['Trading', 'FinTech', 'Bootstrapping'],
        interests: ['Finance', 'Investing'],
        hometown: 'Bengaluru',
      }
    },
    {
      name: 'Groww',
      domain: 'groww.in',
      website: 'https://groww.in',
      sector: 'Fintech',
      subSector: 'Investment',
      stage: 'Unicorn',
      locationCity: 'Bengaluru',
      locationState: 'Karnataka',
      employeeCount: 800,
      fundingTotalUsd: BigInt(500000000),
      lastFundingDate: new Date('2023-10-01'),
      description: 'Stock & mutual fund investing',
      tags: ['Fintech', 'Investment', 'Unicorn'],
      founder: {
        fullName: 'Lalit Keshre',
        role: 'CEO',
        linkedinUrl: 'https://linkedin.com/in/lalitkeshre',
        emailPattern: 'lalit@groww.in',
        verifiedEmail: null,
        emailConfidence: null,
        education: ['IIT Kharagpur'],
        previousCompanies: ['Flipkart'],
        skills: ['FinTech', 'Investing', 'Product'],
        interests: ['Finance', 'Angel Investing'],
        hometown: 'Bengaluru',
      }
    },
    {
      name: 'Slice',
      domain: 'sliceit.com',
      website: 'https://sliceit.com',
      sector: 'Fintech',
      subSector: 'Consumer Credit',
      stage: 'Unicorn',
      locationCity: 'Bengaluru',
      locationState: 'Karnataka',
      employeeCount: 600,
      fundingTotalUsd: BigInt(300000000),
      lastFundingDate: new Date('2022-11-01'),
      description: 'Credit card for young India',
      tags: ['Fintech', 'Consumer Credit', 'Unicorn'],
      founder: {
        fullName: 'Rajan Bajaj',
        role: 'CEO',
        linkedinUrl: 'https://linkedin.com/in/rajnbajaj',
        emailPattern: 'rajan@sliceit.com',
        verifiedEmail: null,
        emailConfidence: null,
        education: ['IIT Delhi'],
        previousCompanies: [],
        skills: ['FinTech', 'Consumer', 'Credit'],
        interests: ['Finance', 'Startups'],
        hometown: 'Delhi',
      }
    },
    {
      name: 'Unacademy',
      domain: 'unacademy.com',
      website: 'https://unacademy.com',
      sector: 'Edtech',
      subSector: 'Online Learning',
      stage: 'Unicorn',
      locationCity: 'Bengaluru',
      locationState: 'Karnataka',
      employeeCount: 3000,
      fundingTotalUsd: BigInt(850000000),
      lastFundingDate: new Date('2022-08-01'),
      description: 'Live classes for competitive exams',
      tags: ['Edtech', 'Online Learning', 'Unicorn'],
      founder: {
        fullName: 'Gaurav Munjal',
        role: 'CEO',
        linkedinUrl: 'https://linkedin.com/in/gauravmunjal',
        emailPattern: 'gaurav@unacademy.com',
        verifiedEmail: null,
        emailConfidence: null,
        education: ['Punjab Engineering College'],
        previousCompanies: [],
        skills: ['EdTech', 'Scaling', 'Live Streaming'],
        interests: ['Education', 'Investing'],
        hometown: 'Chandigarh',
      }
    },
    {
      name: 'Boat',
      domain: 'boatlifestyle.com',
      website: 'https://boatlifestyle.com',
      sector: 'Consumer',
      subSector: 'Audio',
      stage: 'Unicorn',
      locationCity: 'Delhi',
      locationState: 'Delhi',
      employeeCount: 400,
      fundingTotalUsd: BigInt(200000000),
      lastFundingDate: new Date('2023-04-01'),
      description: 'Affordable audio wearables',
      tags: ['Consumer', 'Audio', 'Unicorn'],
      founder: {
        fullName: 'Aman Gupta',
        role: 'Co-Founder',
        linkedinUrl: 'https://linkedin.com/in/amangupta',
        emailPattern: 'aman@boatlifestyle.com',
        verifiedEmail: null,
        emailConfidence: null,
        education: ['Delhi University'],
        previousCompanies: [],
        skills: ['Consumer', 'Hardware', 'D2C'],
        interests: ['Entrepreneurship', 'Shark Tank'],
        hometown: 'Delhi',
      }
    },
  ]
  
  for (const s of sampleStartups) {
    const { founder, ...startupData } = s
    const startup = await prisma.startup.upsert({
      where: { domain: startupData.domain },
      update: startupData,
      create: startupData,
    })
    
    await prisma.founder.upsert({
      where: { id: `founder-${startup.id}` },
      update: { ...founder, startupId: startup.id },
      create: { ...founder, id: `founder-${startup.id}`, startupId: startup.id },
    })
    
    console.log(`✅ Seeded sample: ${s.name} (${founder.fullName})`)
  }
  
  console.log('🎉 Sample seed complete!')
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
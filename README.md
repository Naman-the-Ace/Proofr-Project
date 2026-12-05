# Proofr Cold Email Tool

A cold-emailing tool for Indian startup job seekers. Find relevant founders, generate personalized emails based on commonalities, and track your outreach.

## 🎯 Features

- **Resume Upload & AI Fact Extraction** - Upload PDF resume, extract education, companies, skills, interests using Groq (Llama-3.1-8B)
- **Founder Matching** - Ranked list of 50+ Indian startup founders matched by shared college, company, location, skills, interests
- **Personalized Email Generation** - AI writes cold emails opening with specific commonalities
- **Email Review & Test Send** - Split-view editor, regenerate option, send test emails to yourself
- **Outreach Tracking** - Kanban board: Draft → Sent → Opened → Replied → Meeting Booked
- **Production Ready** - Next.js 14, Prisma, PostgreSQL (Neon), NextAuth, Vercel deployment

## 🏗️ Architecture

```
┌─────────────────┐     ┌─────────────────────────────┐
│   Frontend      │────►│   Backend (Next.js API)     │
│   (Vercel)      │     │   + Prisma ORM              │
│   Next.js 14    │     │   + NextAuth (GitHub)       │
│   TypeScript    │     │   + Groq LLM                │
│   Tailwind CSS  │     │   + Nodemailer (Gmail)      │
└─────────────────┘     └──────────────┬──────────────┘
                                       │
                    ┌──────────────────┼──────────────────┐
                    ▼                  ▼                  ▼
             ┌─────────────┐    ┌─────────────┐    ┌─────────────┐
             │ Neon PG     │    │ Groq LLM    │    │ Gmail SMTP  │
             │ (PostgreSQL)│    │ (Free Tier) │    │ (Test Sends)│
             └─────────────┘    └─────────────┘    └─────────────┘
```

## 🚀 Quick Start

### Prerequisites

- Node.js 20+
- GitHub account (for OAuth)
- Groq API key (free at console.groq.com)
- Neon PostgreSQL database (free at neon.tech)
- Gmail account with App Password (for test emails)

### Installation

```bash
# Clone repo
git clone https://github.com/Naman-the-Ace/Proofr-Project.git
cd Proofr-Project

# Install dependencies
npm install

# Set up environment variables
cp .env.example .env.local
# Edit .env.local with your keys

# Set up database
npx prisma generate
npx prisma db push
npx prisma db seed

# Run development server
npm run dev
```

### Environment Variables

```env
# Database
DATABASE_URL="postgresql://..."

# Auth
NEXTAUTH_SECRET="your-secret"
NEXTAUTH_URL="http://localhost:3000"
GITHUB_ID="your-github-client-id"
GITHUB_SECRET="your-github-client-secret"

# LLM (Groq - FREE)
GROQ_API_KEY="gsk_..."
GROQ_MODEL="llama-3.1-8b-instant"

# Email (Gmail SMTP)
SMTP_HOST="smtp.gmail.com"
SMTP_PORT="587"
SMTP_USER="your-email@gmail.com"
SMTP_PASS="your-gmail-app-password"
EMAIL_FROM="your-email@gmail.com"

# App
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

## 📁 Project Structure

```
Proofr-Project/
├── .github/workflows/       # CI/CD pipelines
├── prisma/
│   ├── schema.prisma        # Database schema
│   └── seed.ts              # 50 startup seed data
├── scripts/
│   └── startups.csv         # Startup data source
├── public/
├── src/
│   ├── app/
│   │   ├── (auth)/          # Login pages
│   │   ├── (dashboard)/     # Protected dashboard pages
│   │   │   ├── onboarding/  # Resume upload → facts → details
│   │   │   ├── matches/     # Ranked founder list
│   │   │   ├── profile/     # Founder detail + email gen
│   │   │   ├── emails/      # Review & edit emails
│   │   │   └── outreach/    # Kanban tracker
│   │   ├── api/             # API routes
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx         # Landing page
│   ├── components/
│   │   ├── ui/              # shadcn/ui components
│   │   ├── layout/          # Header, navigation
│   │   └── ...              # Feature components
│   ├── lib/
│   │   ├── auth.ts          # NextAuth config
│   │   ├── prisma.ts        # Prisma client
│   │   ├── groq.ts          # Groq LLM client
│   │   ├── email.ts         # Nodemailer
│   │   ├── matching.ts      # Matching algorithm
│   │   ├── pdf.ts           # PDF parsing
│   │   └── utils.ts         # Helpers
│   ├── hooks/
│   └── types/
├── .env.example
├── .env.local
├── next.config.mjs
├── package.json
├── tailwind.config.ts
└── tsconfig.json
```

## 🎨 UI Components

Built with [shadcn/ui](https://ui.shadcn.com/) - accessible, customizable components:
- Button, Input, Textarea, Label
- Card, Badge, Avatar
- Tabs, Dialog, DropdownMenu
- Select, Separator, Progress
- Toast, Toaster

## 🔧 Core Algorithms

### Matching Algorithm (Weighted Scoring)

```
Score = Σ(weight × match)

Weights:
- Same College/University: 30%
- Same Previous Company: 25%
- Same Hometown/State: 15%
- Shared Skills/Tech Stack: 15%
- Shared Interests/Activities: 10%
- Same Sector Interest: 5%
```

### Email Generation Prompt

- Opens with specific commonality (first sentence)
- Shows genuine interest in founder's company
- Clear, low-friction ask (15-min call / coffee chat)
- Human tone - no "I hope this email finds you well"
- Signs with user's name

## 💰 Cost Analysis

| Service | Free Tier | Paid (Scale) |
|---------|-----------|--------------|
| Vercel | Unlimited | $20/mo |
| Neon DB | 512 MB | $19/mo |
| Groq LLM | 30 req/min | Pay per token |
| Gmail SMTP | 500/day | Free |
| **Total** | **$0/mo** | **~$50/mo** |

## 🚀 Deployment

### Vercel (Recommended)

1. Push to GitHub
2. Import project in Vercel
3. Add environment variables
4. Deploy

```bash
# Or use Vercel CLI
npm i -g vercel
vercel
```

### Database Migrations

```bash
# Production
npx prisma migrate deploy
```

## 📝 Assignment Submission

This project was built for the **Proofr Full-Stack Tech Internship Assignment** (Dec 2026).

### Submission Checklist

- [x] Hosted tool (Vercel URL)
- [x] GitHub repo with README
- [x] Methodology Doc (Google Doc)
- [x] Database: 50 startups, 10 sectors, 8 cities
- [x] Email finding: Pattern + Groq verification
- [x] No API keys in repo

## 🏆 Key Differentiators

1. **India-First** - Only tool focused on Indian startup ecosystem
2. **Frugal Engineering** - $0 running cost on free tiers
3. **Quality Over Quantity** - 50 hand-curated startups vs scraped thousands
4. **Transparent Matching** - Shows exact commonalities
5. **Founder-Centric** - Built for job seekers targeting founders
6. **Production-Ready** - Auth, DB, deploy pipeline from Day 1

## 📄 License

MIT License - Built for Proofr assignment

## 🤝 Contributing

This is an assignment project. For questions, reach out via GitHub Issues.# Force rebuild 12/06/2026 00:30:36
# Force rebuild 12/06/2026 00:46:13

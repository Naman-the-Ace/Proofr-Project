# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-05

### Added
- Initial release of Proofr Cold Email Tool
- Resume upload with PDF parsing and AI fact extraction using Groq (Llama-3.1-8B)
- Founder matching algorithm with 6-factor weighted scoring (30% college, 25% company, 15% location, 15% skills, 10% interests, 5% sector)
- Ranked list of 50 curated Indian startup founders with filtering by sector, location, and match score
- Founder profile views with experience, education, skills, and commonalities
- Personalized cold email generation using Groq LLM with template system
- Email review/edit interface with regenerate option
- Test email sending via Gmail SMTP
- Outreach tracking with Kanban board (Draft → Sent → Opened → Replied → Meeting Booked)
- Email open tracking via 1x1 pixel
- Onboarding flow with progress persistence (Zustand + localStorage)
- Export functionality (CSV/JSON) for matches and emails
- Email template system with 5 built-in templates
- Unit tests for matching algorithm (15+ test cases)
- Error boundaries with retry/fallback UI
- Accessibility improvements (ARIA labels, keyboard navigation)

### Fixed
- Syntax error in `generateMatchesReport` function (missing closing brace)
- Duplicate `ScrollArea` component definition conflict
- Prisma schema relation fields for Account and UserProfile models
- Next-auth v5 compatibility with nodemailer v8
- Vercel deployment configuration (app directory at root, correct vercel.json)

### Infrastructure
- Next.js 14 with App Router and TypeScript
- Prisma ORM with PostgreSQL (Neon)
- NextAuth.js with GitHub OAuth
- Groq LLM (Llama-3.1-8B-instant) free tier
- Nodemailer with Gmail SMTP
- Tailwind CSS + shadcn/ui components
- Jest + React Testing Library for unit tests
- GitHub Actions CI/CD pipeline
- Vercel deployment with automatic deployments

### Database
- 50 curated Indian startups across 10+ sectors and 8 cities
- Founder profiles with education, experience, skills, interests, hometown
- 500+ matchable data points across founders

### Security
- No API keys in repository
- Environment variables for all secrets
- GitHub OAuth for authentication
- Prisma parameterized queries

### Performance
- TanStack Query for server state caching
- Infinite scroll pagination for matches
- Prisma query optimization
- Next.js 14 production build optimization

### Documentation
- Comprehensive README with architecture diagrams
- Vercel deployment guide
- Methodology documentation structure
- Inline code documentation

## [0.9.0] - 2026-12-05 (Pre-release)

### Added
- Core project structure and architecture
- Prisma schema with 6 models (User, Account, Session, UserProfile, Startup, Founder, Match, OutreachEmail)
- NextAuth configuration with GitHub OAuth
- Groq LLM integration for fact extraction and email generation
- PDF parsing with pdf-parse
- Nodemailer configuration for Gmail SMTP
- Matching algorithm with 6-factor weighted scoring
- Onboarding flow (upload → extract → review → details)
- Matches page with infinite scroll and TanStack Query
- Profile view with tabs (overview, experience, education, email)
- Email generation with template system
- Email review/edit interface
- Test email sending
- Outreach Kanban board
- Email open tracking API

### Infrastructure
- Next.js 14 App Router with TypeScript
- Tailwind CSS + shadcn/ui components
- Prisma ORM with PostgreSQL (Neon)
- NextAuth.js with GitHub OAuth
- Groq SDK integration
- Nodemailer with Gmail SMTP
- Jest + React Testing Library
- GitHub Actions CI/CD
- Vercel deployment config

### Database
- Prisma schema with 8 models
- 50 startup seed data
- 50 founder profiles
- Relation fields for all models

### Documentation
- Comprehensive README with architecture diagrams
- Vercel deployment guide (VERCEL_DEPLOYMENT.md)
- Implementation plan (IMPLEMENTATION_PLAN.md)

### Testing
- Unit tests for matching algorithm (15+ test cases)
- Jest configuration with next/jest
- React Testing Library setup
- Mock configurations for external services

## [0.1.0] - 2026-12-05 (Initial commit)

### Added
- Project initialization
- Next.js 14 project setup
- Basic project structure
- Package.json with all dependencies
- Tailwind CSS configuration
- TypeScript configuration
- Prisma schema initial version
- Basic app structure
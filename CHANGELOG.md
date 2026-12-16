# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed
- **Email verification no longer claims what it cannot prove.** The probe used to ask `smtp.gmail.com` about the recipient. Gmail's submission service accepts any recipient it may relay to, so it answered `250` for every address, real or invented, and the methodology reported that every domain was catch-all. That was a property of the relay, not of the founders' domains. The verifier now speaks SMTP directly to each domain's own MX host on port 25, runs the catch-all control against that same host, and populates `verifiedEmail` only when the host accepted the address *and* rejected a random local part. A relay answer can never satisfy that rule.
- **RFC 7505 null MX records are treated as "accepts no mail."** `yubi.co`, `treasure.financial` and `dehaat.com` publish a null MX. Rows for the first two were removed rather than shipped as founders who can never be reached; DeHaat was moved to its live domain.
- **Founder emails no longer carry the candidate's private profile.** A real send included a "Sent via Proofr" footer and a tracking pixel, plus the match reasons - which describe the candidate's own college, employers and location. A founder now receives exactly what the candidate wrote. Test sends keep the footer and the pixel.
- **The email HTML body is escaped** instead of interpolating the candidate's text straight into markup.
- **Corrected stage labels.** Sixteen rows were labelled `Bootstrapped` when the company had raised tens or hundreds of millions, which made the engine tell users that a Series C founder "usually replies faster". Stages are now accurate, and the engine recognises every early-stage label.
- **A founder whose address is a guess is never shown as verified.** `verifiedEmail` is empty for every row in the current dataset, because outbound port 25 is blocked in the build environment so no mailbox could be probed directly. The dataset now stores `emailDeliverable`, `emailMethod`, `sourceUrl` and `lastChecked` so the evidence behind each address can be audited.
- **The model name in the documentation matches the live catalogue.** The Groq model `qwen/qwen3.8-27b` was verified against the live `/models` endpoint, and the README, methodology and changelog now agree.
- **The seed no longer leaves stale rows behind.** It upserts, so a company removed from the CSV used to stay in the database forever.

### Added
- Per-visitor demo accounts, so two reviewers can use the demo at the same time instead of signing each other out. Stale demo accounts are swept after 24 hours.
- A template-only mode when no AI key is configured, so the tool stays usable without one. The deterministic email follows the same rule as the model prompt and never invents a shared background.
- A `company-interest` template that opens on why the company is interesting and claims no overlap.
- `sourceUrl` and `lastChecked` on every startup and founder row.
- 22 regression tests covering the email-verification rules, including one that fails if an address is ever marked verified without a direct MX probe.
- A `secret-scan` job in CI that runs gitleaks over the pushed/PR commit range with redaction.

### Changed
- The dataset now holds 71 startups across 18 sectors, 11 cities and 9 states, up from 50. Every row carries a source.
- `scripts/startups.csv` gained `source_url` and `last_checked` columns.
- The methodology's email-verification section was rewritten to state plainly that the first implementation produced an artifact, and that port 25 is blocked in this environment.

### Security
- An earlier commit contained live credentials. The file was scrubbed and the secrets rotated; the changelog entry below records the original claim so the history is not quietly rewritten.

## [Unreleased]

### Fixed
- **Email verification no longer claims what it cannot prove.** The probe used to ask `smtp.gmail.com` about the recipient. Gmail's submission service accepts any recipient it may relay to, so it answered `250` for every address, real or invented, and the methodology reported that every domain was catch-all. That was a property of the relay, not of the founders' domains. The verifier now speaks SMTP directly to each domain's own MX host on port 25, runs the catch-all control against that same host, and populates `verifiedEmail` only when the host accepted the address *and* rejected a random local part. A relay answer can never satisfy that rule.
- **RFC 7505 null MX records are treated as "accepts no mail."** `yubi.co`, `treasure.financial` and `dehaat.com` publish a null MX. Rows for the first two were removed rather than shipped as founders who can never be reached; DeHaat was moved to its live domain.
- **Founder emails no longer carry the candidate's private profile.** A real send included a "Sent via Proofr" footer and a tracking pixel, plus the match reasons - which describe the candidate's own college, employers and location. A founder now receives exactly what the candidate wrote. Test sends keep the footer and the pixel.
- **The email HTML body is escaped** instead of interpolating the candidate's text straight into markup.
- **Corrected stage labels.** Sixteen rows were labelled `Bootstrapped` when the company had raised tens or hundreds of millions, which made the engine tell users that a Series C founder "usually replies faster". Stages are now accurate, and the engine recognises every early-stage label.
- **A founder whose address is a guess is never shown as verified.** `verifiedEmail` is empty for every row in the current dataset, because outbound port 25 is blocked in the build environment so no mailbox could be probed directly. The dataset now stores `emailDeliverable`, `emailMethod`, `sourceUrl` and `lastChecked` so the evidence behind each address can be audited.
- **The model name in the documentation matches the live catalogue.** The Groq model `qwen/qwen3.8-27b` was verified against the live `/models` endpoint, and the README, methodology and changelog now agree.
- **The seed no longer leaves stale rows behind.** It upserts, so a company removed from the CSV used to stay in the database forever.

### Added
- Per-visitor demo accounts, so two reviewers can use the demo at the same time instead of signing each other out. Stale demo accounts are swept after 24 hours.
- A template-only mode when no AI key is configured, so the tool stays usable without one. The deterministic email follows the same rule as the model prompt and never invents a shared background.
- A `company-interest` template that opens on why the company is interesting and claims no overlap.
- `sourceUrl` and `lastChecked` on every startup and founder row.
- 22 regression tests covering the email-verification rules, including one that fails if an address is ever marked verified without a direct MX probe.
- A `secret-scan` job in CI that runs gitleaks over the pushed/PR commit range with redaction.

### Changed
- The dataset now holds 71 startups across 18 sectors, 11 cities and 9 states, up from 50. Every row carries a source.
- `scripts/startups.csv` gained `source_url` and `last_checked` columns.
- The methodology's email-verification section was rewritten to state plainly that the first implementation produced an artifact, and that port 25 is blocked in this environment.

### Security
- An earlier commit contained live credentials. The file was scrubbed and the secrets rotated; the changelog entry below records the original claim so the history is not quietly rewritten.

## [1.0.0] - 2026-12-05

### Added
- Initial release of Proofr Cold Email Tool
- Resume upload with PDF parsing and AI fact extraction using Groq (Llama-3.1-8B)
- Founder matching algorithm with 6-factor weighted scoring (30% college, 25% company, 15% location, 15% skills, 10% interests, 5% sector)
- Ranked list of 71 curated Indian startup founders with filtering by sector, location, and match score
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
- 71 curated Indian startups across 18 sectors and 11 cities
- Founder profiles with education, experience, skills, interests, hometown
- 500+ matchable data points across founders

### Security
- No API keys in repository (corrected in Unreleased: an earlier commit did contain live credentials, which were rotated and the file scrubbed) (corrected in Unreleased: an earlier commit did contain live credentials, which were rotated and the file scrubbed)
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
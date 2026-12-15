# Proofr Cold Email Tool

A cold-emailing tool for Indian startup job seekers. Find relevant founders, generate personalized emails based on commonalities, and track your outreach.

**Live:** https://proofr-project-9xxc.vercel.app
**Methodology:** [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md) · **Database note:** [`docs/DATABASE_NOTE.md`](docs/DATABASE_NOTE.md) · **Email verification evidence:** [`docs/email-verification-report.md`](docs/email-verification-report.md) · **Security:** [`docs/SECURITY.md`](docs/SECURITY.md)

## 🎯 Features

- **Resume Upload & AI Fact Extraction** - Upload PDF resume, extract education, companies, skills, interests using Groq (Qwen3.8-27B)
- **Founder Matching** - Ranked list of 71 curated Indian startup founders matched by shared college, company, location, skills, interests
- **Personalized Email Generation** - AI writes cold emails opening with specific commonalities
- **Email Review & Test Send** - Split-view editor, regenerate option, send test emails to yourself
- **Outreach Tracking** - Kanban board: Draft → Sent → Opened → Replied → Meeting Booked
- **Founder Emails** - Every domain is MX-checked and addresses are pattern-inferred at domain level; individual mailboxes are not verified, so nothing is sent to founders unless you explicitly enable real sending
- **Production Ready** - Next.js 14, Prisma, PostgreSQL (Neon), NextAuth, Vercel deployment, `/api/health` endpoint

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

# Optionally verify founder email addresses (MX + SMTP + catch-all)
npm run verify:emails

# Run development server
npm run dev
```

### Verifying founder emails

`npm run verify:emails` resolves MX records for every startup domain, probes each inferred address with a real SMTP `RCPT TO` handshake, checks whether the domain is catch-all, and writes a scored confidence plus a per-founder report to `docs/email-verification-report.md`.

```bash
npm run verify:emails                          # domain checks only
RUN_SMTP_VERIFICATION=1 npm run verify:emails  # also probe addresses
RUN_CATCHALL_TEST=1 npm run verify:emails       # also detect catch-all domains
```

It needs `DATABASE_URL` and, for the SMTP stage, `SMTP_USER` / `SMTP_PASS`.

### Smoke testing a deployment

```bash
npm run smoke          # API level
npm run smoke:browser  # browser level
npm run smoke:ux       # reviewer journey (first visit -> sign in -> every page)
npm run smoke:oauth    # GitHub OAuth transaction (app side)
```

`npm run smoke` drives the live deployment end to end with a real database session: it creates a throwaway user, walks the profile → onboarding → matches → founder → email generation → drafts → test send path, asserts on response bodies rather than status codes alone, and deletes every record it created. It is the check that catches the bugs unit tests cannot — a foreign key that the database rejects, a model the provider has retired, a transport that works locally but is blocked from the deployment's IP range. Point it somewhere else with `SMOKE_BASE_URL`.

`npm run smoke:browser` covers the surface the API suite cannot see. It signs a real browser in with a database session, visits every route and fails on any console error, uncaught exception or error boundary. It also asserts that `/matches` actually lists founder cards, that the sector filter is populated from the catalogue and that the `/emails` tabs render panels. It uses `playwright-core` with the Edge or Chrome already installed on the machine, so there is no browser download.

`npm run smoke:ux` is the closest thing to the reviewer's actual first five minutes: it opens the landing page as a brand-new visitor, checks the login screen offers a working way in, checks a failed GitHub sign-in explains itself instead of showing a dead end, then signs in and walks every dashboard page and a founder profile, failing on any console error.

`npm run smoke:oauth` drives the real GitHub sign-in handshake in a browser and asserts the authorization URL carries the right client id, scope, PKCE challenge and a callback on the deployed origin. It is the check that keeps the app side of OAuth honest. If you also export `GITHUB_SECRET`, it additionally asks GitHub's token endpoint whether the registered callback URL matches and prints the exact value GitHub expects when it does not.

All four suites pass against the live URL.

> Why two suites: an earlier version of this project had a fully green API suite and two pages that crashed on load for every human who visited them. API checks never render a page. If you change this app, run all four.

### Fixing GitHub sign-in

GitHub matches the OAuth callback URL **exactly**, character for character. If the registered callback and the one your deployment requests differ by even a trailing slash, GitHub refuses to hand the session back and the user lands on the login screen again with no explanation.

The OAuth app used for this deployment currently has `http://localhost:3000/api/auth/callback/github` registered. To make GitHub sign-in work against the live URL:

1. GitHub → **Settings** → **Developer settings** → **OAuth Apps** → your app
2. Set **Callback URL** to `https://proofr-project-9xxc.vercel.app/api/auth/callback/github`
3. Save. The change is live immediately — no redeploy needed.

`NEXTAUTH_URL` must be the same public origin, and it already is.

Until that one field is updated, the login screen offers **"Explore with a sample profile"**, which signs the visitor into a shared demo account with a completed profile so the product can be reviewed end to end. The demo account is opt-in (`DEMO_MODE=true`), is a single fixed identity, and is switched off by removing that variable.

> The demo path is a safety net, not a replacement. It exists so a reviewer is never locked out by an OAuth configuration that lives outside the repository.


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
GROQ_MODEL="qwen/qwen3.8-27b"

# Email (SMTP for local dev, Resend HTTP API for production)
SMTP_HOST="smtp.gmail.com"
SMTP_PORT="587"
SMTP_USER="your-email@gmail.com"
SMTP_PASS="your-gmail-app-password"
EMAIL_FROM="your-email@gmail.com"

# Optional: transactional email API used when present (recommended on Vercel)
RESEND_API_KEY="re_..."
RESEND_FROM="Proofr <onboarding@resend.dev>"
# Resend's sandbox domain can only send to the account owner's address.
# Set this so the test-send button works in production.
TEST_RECIPIENT_EMAIL="your-inbox@example.com"

# App
NEXT_PUBLIC_APP_URL="http://localhost:3000"

# Optional: shared demo account so reviewers are never locked out by an
# OAuth configuration that lives outside the repository.
DEMO_MODE="false"
NEXT_PUBLIC_DEMO_MODE="false"
```

> Gmail rejects app-password SMTP authentication from Vercel's datacenter IPs with `535-5.7.8`, even when the same credentials work locally. Set `RESEND_API_KEY` in production so sending goes over HTTPS instead. `GET /api/health` reports which transport is active and whether it is reachable.
>
> `TEST_RECIPIENT_EMAIL` is only consulted when the `from` address is a Resend sandbox domain (`@resend.dev`). Resend restricts sandbox sends to the account owner's own address, so the override routes test sends there. With a verified sending domain the signed-in user's own address is used, and the variable is ignored.
>
> **`NEXTAUTH_URL` must be the deployed origin in production.** Auth.js builds the GitHub authorization request from it, so if it still says `http://localhost:3000` the OAuth callback is sent to the user's own machine and sign-in silently fails. Set it to your live URL, and set the GitHub OAuth app's callback URL to `<NEXTAUTH_URL>/api/auth/callback/github`. `npm run smoke` asserts this, so the mistake cannot come back unnoticed.
>
> **`NEXT_PUBLIC_APP_URL` must be the public https URL in production.** It is used to build open-tracking pixels, and the app now refuses to build one against `localhost` rather than sending the pixel to the reviewer's own machine.

### Sending to a founder

`POST /api/emails/send` can send to the founder's known address, but it is gated behind the `ENABLE_REAL_FOUNDER_SENDING` feature flag (off by default) and requires a verified sending domain. Resend's sandbox domain (`onboarding@resend.dev`) may only deliver to the account owner's own inbox, so until both are configured the endpoint returns `503` and the UI hides the founder-send button rather than offering one that cannot work. Test sends always go to your own inbox.

To enable it:

1. Add a domain in the Resend dashboard and publish its SPF and DKIM records at the registrar.
2. Set `RESEND_FROM="Proofr <hello@yourdomain.com>"`.
3. Replace the send-only API key with one that has domain access.

No application code changes are needed.

## 📁 Project Structure

```
Proofr-Project/
├── .github/workflows/       # CI/CD pipelines
├── app/                     # Next.js App Router
│   ├── (auth)/              # Login pages
│   ├── (dashboard)/         # Protected dashboard pages (route group: no URL prefix)
│   │   ├── onboarding/      # Resume upload → facts → details
│   │   ├── matches/         # Ranked founder list
│   │   ├── profile/         # Founder detail + email gen
│   │   ├── emails/          # Review & edit emails
│   │   └── outreach/        # Kanban tracker
│   ├── api/                 # API routes
│   │   ├── auth/demo/       # Shared demo session (opt-in)
│   │   └── health/          # Database + email transport reachability
│   ├── privacy/
│   ├── terms/
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx             # Landing page
├── docs/
│   ├── METHODOLOGY.md               # 9-section methodology document
│   ├── DATABASE_NOTE.md             # Database note for the submission form
│   └── email-verification-report.md # Generated verification evidence
├── prisma/
│   ├── schema.prisma        # Database schema (9 models)
│   └── seed.ts              # Idempotent seed from scripts/startups.csv
├── scripts/
│   ├── startups.csv         # Startup data source (71 startups)
│   ├── verify-emails.ts     # MX + SMTP + catch-all verification
│   ├── e2e-smoke.js         # Live API smoke test (npm run smoke)
│   ├── browser-smoke.js     # Live browser smoke test (npm run smoke:browser)
│   └── ux-check.js          # Reviewer-journey smoke test (npm run smoke:ux)
├── public/
├── src/
│   ├── components/
│   │   ├── ui/              # shadcn/ui components
│   │   ├── layout/          # Header, navigation
│   │   └── ...              # Feature components
│   ├── lib/
│   │   ├── auth.ts          # NextAuth config
│   │   ├── prisma.ts        # Prisma client
│   │   ├── groq.ts          # Groq LLM client
│   │   ├── email.ts         # SMTP + Resend transports
│   │   ├── matching.ts      # Matching algorithm
│   │   ├── templates.ts     # Email templates
│   │   ├── tracking.ts      # Open tracking
│   │   ├── export.ts        # CSV/JSON export
│   │   ├── json.ts          # BigInt-safe JSON boundary
│   │   ├── validation.ts    # zod request schemas
│   │   ├── pdf-client.ts    # Client-side PDF validation
│   │   └── utils.ts         # Helpers
│   ├── hooks/
│   └── types/
├── .env.example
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
- Same Hometown (city): 15%
- Same State (when city differs): 8%
- Shared Skills/Tech Stack: 15% (Jaccard)
- Shared Interests/Activities: 10% (Jaccard)
- Same Sector Interest: 5%

College aliases and company suffixes are normalised first, so
"Indian Institute of Technology Bombay" matches "IIT Bombay" and
"Razorpay Private Limited" matches "Razorpay". Founders with a zero
score are not shown, and every match carries the plain-English reasons
that produced its score.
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
| Vercel | 100 deploys/day, 1M invocations/mo | $20/mo |
| Neon DB | 512 MB | $19/mo |
| Groq LLM | 30 req/min | Pay per token |
| Resend | 3,000 emails/mo | $20/mo |
| GitHub Actions | 2,000 min/mo | $0 |
| **Total** | **$0/mo** | **~$200/mo at 10k users** |

Verifying founder emails costs effectively **$0** at any size - pattern
generation and MX resolution are free, and the SMTP prober uses a free
authenticated session. The constraint is time (about 3 seconds per
address) and the risk of the sending account being throttled, not money.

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

The schema is still moving, so the project uses `db push` rather than a
migration ladder:

```bash
# Apply the schema and load the data
npx prisma db push
npx prisma db seed
```

Run `npm run verify:emails` after seeding to populate the email
confidence scores and generate the verification report.

### Verifying the deployment

```bash
curl https://proofr-project-9xxc.vercel.app/api/health
```

```json
{ "status": "ok", "database": "up", "email": "ok", "transport": "resend", "latencyMs": 42 }
```

The endpoint reports reachability only - never configuration values.

## 📝 Assignment Submission

This project was built for the **Proofr Full-Stack Tech Internship Assignment** (Dec 2026).

### Submission Checklist

- [x] Hosted tool (Vercel URL)
- [x] GitHub repo with README
- [x] Methodology Doc (9 required sections, in `docs/METHODOLOGY.md`)
- [x] Database Note (in `docs/DATABASE_NOTE.md`)
- [x] Database: 71 startups, 71 founders, 18 sectors, 11 cities, 9 states
- [x] Email finding: pattern + MX + SMTP RCPT TO + catch-all detection, with confidence scores
- [x] No API keys in the repository — a secret scan runs on every push in CI, and `.env*` is gitignored. (An earlier commit did contain live credentials in `VERCEL_DEPLOYMENT.md`; they were removed and rotated, and the scan above is the guard that stops it happening again.)

## 🏆 Key Differentiators

1. **India-First** - Only tool focused on Indian startup ecosystem
2. **Frugal Engineering** - $0 running cost on free tiers
3. **Quality Over Quantity** - 71 hand-curated, MX-checked startups vs scraped thousands
4. **Honest Verification** - catch-all domains detected and reflected in the confidence score
5. **Transparent Matching** - Shows exact commonalities, not just a number
6. **Founder-Centric** - Built for job seekers targeting founders
7. **Production-Ready** - Auth, DB, deploy pipeline and health checks from Day 1

## 📄 License

MIT License - Built for Proofr assignment

## 🤝 Contributing

This is an assignment project. For questions, reach out via GitHub Issues.

# Proofr Cold Email Tool

Proofr helps Indian startup job seekers find relevant founders, understand why each person matched, and draft a personalized cold email. The product is a Next.js application with a curated founder directory, deterministic matching, Groq-assisted drafting, test sending, and an outreach board.

- **Deployed URL:** https://proofr-project-9xxc.vercel.app
- **Methodology:** [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md)
- **Database note:** [`docs/DATABASE_NOTE.md`](docs/DATABASE_NOTE.md)
- **Email-verification evidence:** [`docs/email-verification-report.md`](docs/email-verification-report.md)
- **Security model:** [`docs/SECURITY.md`](docs/SECURITY.md)

## What the product does

- **Resume onboarding:** upload a text-based PDF, extract education, employers, skills, interests, hometown, and activities with Groq, then correct the extracted facts before use.
- **Founder directory:** seed 71 curated Indian startups and one founder per startup from `scripts/startups.csv`.
- **Explainable matching:** rank shared-background matches ahead of adjacent company-level suggestions and display the reasons for each result.
- **Grounded email drafting:** generate a draft from the authenticated user's persisted profile, freshly computed match evidence, and stored founder/company facts. A deterministic fallback is used when AI is unavailable or its output fails validation.
- **Review before sending:** edit the subject and body before any send.
- **Safe test sends:** send a test copy to the candidate's inbox, or to the explicitly configured test inbox for Resend sandbox/demo use. Test sends never target a founder.
- **Restricted founder sending:** the separate founder-send endpoint is off by default and requires several independent safeguards described below.
- **Outreach tracking:** track Draft, Sent, Opened, Replied, and Meeting Booked. Replied and meeting states are maintained manually; there is no inbound-mail integration.

## Architecture

```text
Browser (Next.js App Router, React, Tailwind)
                  |
                  v
Next.js route handlers ---- Prisma ---- Neon PostgreSQL
                  |
                  +------ Groq (resume extraction and drafting)
                  |
                  +------ Resend HTTPS API or local SMTP (email delivery)
```

- **Framework:** Next.js 14.2.35, React 18, TypeScript
- **Authentication:** NextAuth v5 beta, GitHub OAuth, database sessions, Prisma adapter
- **Database:** Prisma 5.22 and PostgreSQL; Neon is the documented hosted option
- **AI:** Groq SDK; the default configured model is `qwen/qwen3.8-27b`
- **Email:** Resend for production delivery, Nodemailer/SMTP for local test sending
- **Deployment:** Vercel configuration and GitHub Actions workflows are included

## Quick start

### Prerequisites

- Node.js 20 or later
- A PostgreSQL database
- GitHub OAuth credentials for normal sign-in
- A Groq API key for AI extraction/drafting; drafting has a deterministic fallback, but resume extraction requires the provider
- Resend or SMTP credentials only if you want to deliver test emails

### Install and run

```bash
git clone https://github.com/Naman-the-Ace/Proofr-Project.git
cd Proofr-Project
npm ci
cp .env.example .env.local
# Edit .env.local with local values.

npm run db:push
npm run db:seed
npm run dev
```

Open `http://localhost:3000`. The package `postinstall` script runs `prisma generate`; the build script also runs it explicitly.

### Environment variables

```env
# Database
DATABASE_URL="postgresql://user:password@host:5432/dbname?sslmode=require"

# Auth
NEXTAUTH_SECRET="generate-with-openssl-rand-base64-32"
NEXTAUTH_URL="http://localhost:3000"
GITHUB_ID="your-github-oauth-app-id"
GITHUB_SECRET="your-github-oauth-app-secret"

# Groq
GROQ_API_KEY="gsk_..."
GROQ_MODEL="qwen/qwen3.8-27b"

# Email delivery
RESEND_API_KEY="re_..."
RESEND_FROM="Proofr <onboarding@resend.dev>"
TEST_RECIPIENT_EMAIL="your-inbox@example.com"
SMTP_HOST="smtp.gmail.com"
SMTP_PORT="587"
SMTP_USER="your-email@gmail.com"
SMTP_PASS="your-gmail-app-password"
EMAIL_FROM="your-email@gmail.com"

# Off by default; see "Founder sending" below.
ENABLE_REAL_FOUNDER_SENDING="false"

# Public application origin, used for tracking URLs
NEXT_PUBLIC_APP_URL="http://localhost:3000"

# Optional per-visitor demo accounts
DEMO_MODE="false"
NEXT_PUBLIC_DEMO_MODE="false"
```

For production, `NEXTAUTH_URL` and `NEXT_PUBLIC_APP_URL` must be the public HTTPS origin. In the GitHub OAuth app, register exactly:

```text
<NEXTAUTH_URL>/api/auth/callback/github
```

Never commit real values. `.env.example` contains placeholders only.

## Founder-email evidence

The directory deliberately distinguishes an inferred address from a verified mailbox:

- `emailPattern` is a generated `firstname@company-domain` address.
- `emailDeliverable` records whether the domain publishes usable MX records. It is **domain-level evidence**, not proof that the inferred mailbox exists or that a message will be delivered.
- `verifiedEmail` is populated only when the domain's own MX host accepts the candidate address and rejects a random local part at the same host.

The committed report covers 71 founders: 70/71 domains publish MX records, while **0/71 individual mailboxes are proven**. Outbound port 25 was unavailable in the build environment, so the committed report contains no completed direct-mailbox probes.

Run verification after seeding:

```bash
npm run verify:emails
```

Optional SMTP stages, from a host and network that permit them:

```bash
RUN_SMTP_VERIFICATION=1 npm run verify:emails
RUN_SMTP_VERIFICATION=1 RUN_CATCHALL_TEST=1 npm run verify:emails
```

The SMTP prober stops after `RCPT TO`; it does not send `DATA` or deliver a message. Results and limitations are recorded in `docs/email-verification-report.md`.

## Matching behavior

`src/lib/matching.ts` calculates a heuristic score, not a probability. Shared-background evidence receives the base weights:

| Signal | Base weight |
| --- | ---: |
| Same college/university | 0.30 |
| Same previous company | 0.25 |
| Same hometown (`city, state`) | 0.15 |
| Same state when the full hometown differs | 0.08 |
| Shared skills, scaled by Jaccard similarity | up to 0.15 |
| Shared interests, scaled by Jaccard similarity | up to 0.10 |
| Preferred sector | 0.05 |

Company-level adjacent relevance can add smaller startup-city/state, sector-word-overlap, and early-stage signals. Adjacent contributions are halved before being added, and the displayed score is capped at 1.0.

- Tier 1 contains genuine shared-background matches and always ranks before Tier 2.
- Tier 2 contains sector/company-level suggestions; it must not be described as a shared relationship in an email.
- If fewer than 10 shared-background matches exist, adjacent suggestions top the list up to 10 results. When a no-signal founder is included in that top-up, the reason is explicitly company-level rather than an invented commonality.
- Ties use funding and then company name for deterministic ordering. Sequential ranks are persisted.
- `GET /api/matches` recomputes the full catalogue on each request, upserts current results, removes stale rows, and only then filters and paginates.

College aliases and company suffixes are normalized, but distinct NIT campuses remain distinct. Match reasons are the evidence used by the email writer.

## Email-generation grounding

The generation route does not accept or trust client-supplied profile facts. It:

1. Loads the authenticated user's persisted profile and the requested founder/company record.
2. Recomputes match evidence from the current profile so an old `Match` row cannot introduce a stale relationship.
3. Separates shared-background evidence from situational/company context.
4. Supplies stored company description, sub-sector, and location instead of asking the model to invent company specifics.
5. Instructs the model not to fabricate relationships, experiences, products, achievements, metrics, or company details.
6. Validates JSON shape and deterministic grounding rules. Drafts without the required shared evidence, or drafts that claim a relationship when none exists, fall back to the deterministic writer.

Missing AI configuration, provider errors, malformed JSON, and unusable output all use the fallback draft. Relationship-specific templates also require their corresponding evidence.

These controls reduce hallucination risk; they do not prove that every generated sentence is true. The user must review and edit the draft before sending.

## Email-sending safety

### Test sends

`POST /api/emails/send-test` never selects a founder address. The recipient is normally the signed-in user's email. Two cases require `TEST_RECIPIENT_EMAIL`:

- Resend's sandbox can deliver only to the account owner's inbox.
- Demo accounts use the reserved, non-deliverable `@proofr.local` domain and therefore need a real configured test inbox.

If a demo test send has no valid configured recipient, the endpoint returns `503` instead of pretending to send. Test copies may contain a product footer and an open-tracking pixel.

### Founder sending

`POST /api/emails/send` requires all of the following:

- a non-demo authenticated user;
- JSON body `confirm: true`;
- `ENABLE_REAL_FOUNDER_SENDING="true"`;
- `RESEND_API_KEY` and a custom `RESEND_FROM` domain verified in the Resend dashboard;
- an individually verified `Founder.verifiedEmail` for that founder.

SMTP and the Resend sandbox cannot be used for founder sending. Inferred `emailPattern` addresses are never used. The API and outreach UI apply the same opt-in/transport checks, and the UI also requires a verified recipient.

To enable the feature intentionally, verify a custom domain in Resend, configure its sender and API key, keep the feature flag off until ready, and ensure the recipient evidence is genuinely populated. With the committed dataset's 0 verified mailboxes, founder sending remains unavailable even if the transport is configured.

A send record is reset to `DRAFT` before the provider call and becomes `SENT` only after provider acceptance. Founder bodies contain only the edited text: no product footer, match reasons, or tracking pixel.

## Demo accounts

Set both demo flags to `true` only when demo access is intended. Each visitor receives a separate temporary account with the same sample profile and independently generated matches/drafts. Accounts are not a shared identity; stale demo accounts are swept opportunistically after 24 hours when demo sign-in is used.

Demo accounts cannot send to founders. For demo test sends, set `TEST_RECIPIENT_EMAIL` to an inbox controlled by the operator.

## Validation

Local gate:

```bash
npm run lint
npm run typecheck
npm test -- --runInBand
npm run build
npm run check:secrets
```

Additional scripts:

```bash
npm run smoke             # live API journey; uses real configured services and DB
npm run smoke:browser     # browser smoke checks
npm run smoke:ux          # first-visit/reviewer journey
npm run smoke:oauth       # OAuth request/callback checks
npm run smoke:fresh       # profile-less user audit
npm run smoke:onboarding  # real PDF onboarding journey
npm run smoke:demo        # two-visitor demo isolation
```

The live smoke scripts are not unit tests and are not safe to treat as credential-free checks. They require the documented environment, may create temporary records, and can call real providers. Use `SMOKE_BASE_URL` or `APP_URL` as supported by the individual script. No claim is made here that they pass against a deployment without running them there.

CI runs secret scanning, lint, typecheck, tests, and a production build. Gitleaks scans the pushed/PR commit range with redaction; the local scanner checks tracked files without contacting providers or printing secret values.

## Deployment

The Vercel project needs the application environment variables above. The GitHub Actions deploy workflow additionally requires these **repository Actions secrets**:

- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`

Add them under GitHub **Settings → Secrets and variables → Actions**. They are not application runtime variables and must not be hardcoded. If they are absent, the Vercel action fails before deployment. The main CI workflow does not need production credentials for lint, typecheck, unit tests, build, or local secret scanning.

Database setup for a new environment:

```bash
npm run db:push
npm run db:seed
```

This project currently uses `db push`, not a migration ladder. Back up and review schema changes before applying them to a shared database.

## Project map

```text
app/
  (auth)/                 Login and demo entry
  (dashboard)/            Onboarding, matches, profiles, emails, outreach
  api/                    Auth, profile, matching, generation, sending, health
prisma/
  schema.prisma           Nine models plus EmailStatus
  seed.ts                 Idempotent CSV seed
scripts/
  startups.csv            Curated source dataset
  verify-emails.ts        MX/SMTP verification and report generation
  *-smoke.js, *-check.js  Optional live operational checks
src/lib/
  matching.ts             Scoring, tiers, reasons, ranking
  groq.ts                 Extraction, prompting, model fallback
  email-output.ts         Output schema, grounding checks, fallback writer
  templates.ts            Evidence-aware deterministic templates
  email.ts                Transport selection and recipient/sending safeguards
  outreach-body.ts        Test/founder body composition and escaping
  demo-seed.ts            Per-visitor demo matches and drafts
  __tests__/              Jest unit suites
```

## Known limitations

- The 71-founder directory is small and its public facts can become stale.
- MX evidence and pattern inference do not prove an individual mailbox.
- The matching score is hand-weighted and uncalibrated.
- AI output still requires human review; schema and phrase checks cannot prove semantic truth.
- Image-only PDFs require manual profile entry; OCR is not implemented.
- There is no bulk-send queue, bounce/complaint processing, suppression list, inbound reply detection, or API rate limiting.
- Third-party free-tier quotas and prices change. A low-volume deployment can use free tiers, but current provider limits and paid costs must be checked in the provider dashboards rather than inferred from this document.

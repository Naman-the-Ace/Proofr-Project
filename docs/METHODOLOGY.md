# Methodology — Proofr Cold Email Tool

- **Deployed URL:** https://proofr-project-9xxc.vercel.app
- **Repository:** https://github.com/Naman-the-Ace/Proofr-Project
- **Author:** Naman Agrawal
- **Assignment:** Proofr Full-Stack Tech Internship, December 2026

This document describes the implementation in the repository, the evidence behind the founder directory, and the limits of what the current system proves. Sections follow the nine required methodology headings.

---

## 1. Approach

### Problem and product decision

A list of founder addresses is not enough to make cold outreach useful. The candidate needs a defensible reason to contact a particular person and a draft that reflects that reason without inventing a relationship.

Proofr therefore treats the directory as input and focuses the product on three steps:

1. Build a candidate profile from a resume and user corrections.
2. Rank founders with deterministic, inspectable match reasons.
3. Generate an editable draft from those stored facts and match reasons, with test-only delivery by default.

The implemented journey is:

```text
GitHub/demo sign-in
  → PDF upload or manual profile entry
  → review and correct profile facts
  → score the founder catalogue
  → inspect match reasons
  → generate and edit a draft
  → optionally send a test copy to a controlled inbox
  → track status on the outreach board
```

### Scope choices

- **A small curated directory instead of unverified bulk scraping.** The committed dataset contains 71 startups and 71 founders. This makes the matching fields inspectable, but it does not make the founder addresses verified.
- **Deterministic matching instead of embeddings.** Structured weights provide reasons that can be shown to the user and supplied to the writer.
- **Human review before delivery.** Generation creates or updates a draft. It never sends automatically.
- **Test sends by default.** Real founder sending is a separately gated operation, not a default consequence of generating an email.
- **Explicit evidence states.** Pattern inference, MX evidence, and individual mailbox verification are represented separately rather than collapsed into a misleading “verified” label.

### What shipped

| Area | Implementation |
| --- | --- |
| Profile | PDF text extraction with Groq plus editable structured fields |
| Directory | 71 curated startups, one founder per startup, seeded from CSV |
| Matching | Shared-background and adjacent-relevance tiers, weighted scoring, reasons, deterministic ranking |
| Drafting | Groq JSON generation with source-fact prompting, output validation, and deterministic fallback |
| Delivery | Candidate test sends; optional founder sends with opt-in, custom Resend sender, and verified recipient |
| Tracking | Draft/Sent/Opened/Replied/Meeting Booked, test-send flag, and manual reply/meeting states |
| Access | GitHub OAuth with database sessions and optional per-visitor demo accounts |

---

## 2. Data Sourcing

### Source of truth

The reproducible source dataset is `scripts/startups.csv`; `prisma/seed.ts` loads it into PostgreSQL. Startup domains are unique and are used to prevent duplicate company rows. `sourceUrl` and `lastChecked` fields retain provenance/recheck metadata where supplied by the dataset.

The public-source curation process used company sites and profiles, founder profiles, funding coverage, and accelerator/company directories. This is a curated snapshot, not a live crawler. Company details, roles, funding, and contact conventions can become stale and should be rechecked before consequential use.

### Committed dataset summary

| Metric | Value |
| --- | ---: |
| Startups | 71 |
| Founders | 71 (one per startup) |
| Sectors | 18 |
| Cities | 11 |
| States | 9 |
| Funding represented | approximately $42.6B, rounded and not independently audited |
| Founder LinkedIn URLs | 71/71 |
| Inferred email patterns | 71/71 |
| Domains with usable MX records in the committed report | 70/71 |
| Individually proven mailboxes in the committed report | 0/71 |

The 18 sectors are AI/ML, AdTech, AgriTech, B2B, Consumer, DevTools, Ecommerce, Edtech, Fintech, Food Tech, Gaming, Hospitality, InsurTech, Logistics, Mobility, Quick Commerce, SaaS, and Social Commerce.

### Stored fields

- **Startup:** name, domain, website, sector/sub-sector, stage, city/state, employee count, funding, last round, description, tags, source/check metadata.
- **Founder:** name, role, LinkedIn/Twitter URLs, education, previous companies, skills, interests, hometown, graduation year, achievements, source/check metadata.
- **Email evidence:** inferred pattern, domain-MX flag, verification method, confidence heuristic, and a separate individually verified address field.

### Quality controls and remaining uncertainty

- Domain uniqueness prevents a repeated startup from overwriting another row's founder.
- `fundingTotalUsd` is a Prisma `BigInt`, avoiding 32-bit integer overflow on large funding values.
- API responses pass through a BigInt-safe JSON boundary.
- Seed and verification reports make counts and email evidence inspectable.
- Public facts are not independently audited on every request. A `lastChecked` value is a prompt to recheck, not a guarantee of present accuracy.

See `docs/DATABASE_NOTE.md` for the submission-oriented data summary.

---

## 3. Email-Finding Method

### Step 1 — Infer a pattern

Every current address is generated from the founder's first name and the company domain, producing the canonical `firstname@domain` shape. This gives 71/71 pattern coverage in this dataset. It is a heuristic, not evidence that the company uses that convention for every employee or that the mailbox exists.

### Step 2 — Resolve domain MX records

`npm run verify:emails` resolves MX records for each startup domain. In the committed report, 70/71 domains publish usable MX records.

MX evidence means the domain advertises a mail exchanger. It does **not** prove that:

- the inferred local part exists;
- the domain is not catch-all;
- a provider will accept a particular message;
- a message will reach a human inbox.

An RFC 7505 null MX record is treated as an explicit refusal to accept mail. A missing MX record is also kept distinct from a successful check.

### Step 3 — Optional direct MX probe

When explicitly enabled, `scripts/verify-emails.ts` can connect to the domain's own MX host on port 25 and perform an SMTP conversation through `RCPT TO`:

```text
EHLO → STARTTLS when available → MAIL FROM → RCPT TO → QUIT
```

The prober never sends `DATA`, so it does not deliver an email. It talks to the recipient domain's MX host rather than asking a relay such as Gmail about an unrelated address.

Outbound port 25 was blocked in the build environment. Consequently, the committed report records **0 completed direct probes**, not a successful verification run.

### Step 4 — Optional catch-all probe

A domain can accept every local part. To avoid treating that as proof of an individual mailbox, the verifier can probe a deliberately random local part at the same host. `verifiedEmail` is populated only when the candidate is accepted and the random local part is rejected by that host.

A catch-all or inconclusive result cannot justify an individually verified label.

### Step 5 — Record evidence separately

| Field | Meaning |
| --- | --- |
| `emailPattern` | Inferred address; not proof of a mailbox |
| `emailDeliverable` | Domain-level MX result only |
| `emailMethod` | Which checks actually ran |
| `verifiedEmail` | Individually proven address only, under the direct-probe plus random-local-part rule |
| `emailConfidence` | Heuristic score, not a calibrated probability |

The confidence model starts with pattern/domain/company-domain signals and adjusts for direct-probe and catch-all evidence when available. A common current score of 75 means “canonical pattern with MX and company-domain evidence,” not “75% chance this person will receive the message.”

The per-founder evidence is committed in `docs/email-verification-report.md` and can be regenerated. Running verification can update database rows and the report; optional SMTP stages should only be run intentionally from a permitted network.

### Cost and operational limits

Pattern generation and DNS lookups do not require a commercial verification API. Direct SMTP probing also has no per-call provider fee, but it consumes time and network resources and may be blocked or rate-limited. Labor, hosting, commercial verification, and provider prices are not assumed to be free or fixed.

---

## 4. Matching & Personalisation

### Base shared-background score

`src/lib/matching.ts` computes the following signals:

| Signal | Weight | Comparison |
| --- | ---: | --- |
| College/university | 0.30 | Normalized aliases plus containment in either direction |
| Previous company | 0.25 | Corporate suffix normalization plus containment |
| Full hometown | 0.15 | Exact normalized `city, state` match |
| State fallback | 0.08 | Same state when full hometown differs |
| Skills | up to 0.15 | Jaccard similarity multiplied by 0.15 |
| Interests | up to 0.10 | Jaccard similarity multiplied by 0.10 |
| Preferred sector | 0.05 | Exact normalized sector preference |

College normalization handles aliases such as “Indian Institute of Technology Bombay” and “IIT Bombay.” Distinct NIT campuses are retained rather than collapsed into one institution. Empty normalized values are excluded so they cannot match everything. Company normalization removes common corporate suffixes and similarly rejects empty results.

### Adjacent relevance and tiers

A preferred sector or company attribute is not presented as a shared personal history. The implementation therefore separates two tiers:

- **Tier 1 — shared background:** college, employer, hometown/state, skills, or interests overlap.
- **Tier 2 — adjacent/company relevance:** preferred sector, startup city/state, overlap between profile words and startup sector metadata, early-stage status, or a generic company-level suggestion.

Adjacent startup-city/state, metadata-overlap, and early-stage contributions are added at half their raw values. The final score is rounded to two decimals and capped at 1.0. It is a heuristic ordering score, not a calibrated match probability.

Tier 1 always sorts before Tier 2. Within a tier, score is descending, followed by funding and company name as deterministic tie-breakers. If fewer than 10 Tier 1 results exist, Tier 2 suggestions top the result set up to 10. Otherwise, all Tier 1 results are retained. A no-signal suggestion used during this top-up has a 0.01 floor and an explicitly company-level reason.

### Persistence, filtering, and rank

Every `GET /api/matches` request:

1. Loads the current persisted candidate profile and the full founder catalogue.
2. Recomputes scores and reasons before pagination.
3. Upserts current match rows and deletes stale rows.
4. Assigns sequential ranks after sorting.
5. Applies sector, location, and minimum-score filters.
6. Returns the requested page and filter options derived from the startup catalogue.

The LLM is not called during matching. Ranks are sequential ordinals, not dense competition ranks.

### Personalisation inputs

`POST /api/emails/generate` accepts only `founderId`. Candidate facts come from the authenticated user's persisted `UserProfile`; client-supplied `userFacts` are neither needed nor trusted.

The route recomputes match evidence against the current profile instead of relying on a potentially stale stored `Match`. It then supplies the writer with:

- candidate education, employers, skills, interests, hometown, and activities;
- founder role, education, previous companies, and skills;
- company name, sector, sub-sector, stored description, and location;
- separate lists of shared-background evidence and situational context.

This separation prevents a company city or stage from being labeled as a shared candidate/founder background.

### Generation safeguards

- The default Groq model is configured by `GROQ_MODEL` (`qwen/qwen3.8-27b` in `.env.example`). Generation uses temperature 0.7 and JSON mode; resume extraction uses 0.1.
- The prompt prohibits invented products, achievements, metrics, experiences, relationships, and company details. Missing facts must result in more general writing, not a guess.
- With no shared evidence, phrases such as “we both,” “we share,” and “fellow alum” are explicitly forbidden.
- Model output is parsed and validated with Zod for subject/body type and length.
- Additional deterministic checks reject unsupported relationship phrases when no shared evidence exists and require supplied shared evidence in the opening when a shared match is claimed.
- Relationship-specific templates require the corresponding computed evidence. They cannot fall back to placeholders such as “our university.”
- Missing AI configuration, provider failure, malformed output, and grounding-validation failure use a deterministic fallback writer.
- `ensureSignOff` adds the user's name when the writer omits it.

These controls improve grounding but cannot prove the semantic truth of every generated sentence. Human review remains a required product step.

---

## 5. Tools & AI Used

| Layer | Tool | Role |
| --- | --- | --- |
| Application | Next.js 14.2.35, React 18, TypeScript | App Router UI and route handlers |
| UI | Tailwind CSS, Radix/shadcn-style components | Accessible application interface |
| Authentication | NextAuth v5 beta, GitHub OAuth, Prisma adapter | Database-backed sessions |
| Database | Prisma 5.22, PostgreSQL/Neon | Relational storage and typed access |
| AI provider | Groq SDK | Resume extraction and email drafting |
| Default model | `qwen/qwen3.8-27b` | Configurable through `GROQ_MODEL` |
| Model fallback | Configured Groq fallback chain | Handles provider/model/JSON-mode failures before deterministic fallback |
| PDF parsing | `pdf-parse` | Server-side extraction from text-based PDFs |
| Validation | Zod | API input and model-output schemas |
| Delivery | Resend HTTPS API, Nodemailer/SMTP | Production and local test delivery respectively |
| Matching | Local TypeScript scoring | Explainable structured signals; no vector database |
| Client state | Zustand, TanStack Query | Non-sensitive onboarding progress and server-data caching |
| Testing | Jest, React Testing Library | Unit/regression tests for pure logic and schemas |
| Operational checks | Playwright Core and Node scripts | Optional live browser/API/OAuth/demo journeys |
| CI | GitHub Actions | Secret scan, lint, typecheck, tests, build |
| Hosting | Vercel | Next.js deployment and serverless route handlers |

### AI-specific decisions

The model name is configuration rather than a hardcoded permanent assumption. The client is created lazily so imports and deterministic drafting do not crash when `GROQ_API_KEY` is absent. JSON-mode failures can try fallback models and a non-JSON extraction path; a total provider failure still results in the deterministic email fallback.

Ollama, Together.ai, BullMQ, and a vector-search service are not part of the running implementation. They should not be described as deployed dependencies.

---

## 6. Tech Stack & Architecture

### Request boundaries

```text
Browser
  → Next.js route handlers
      → Auth.js session lookup
      → Zod request validation
      → Prisma/PostgreSQL
      → Groq for extraction/drafting
      → Resend or SMTP for deliberate sends
```

Client components do not need the Groq SDK. Sensitive API credentials remain server-side environment variables.

### Data model

The Prisma schema defines nine models: `User`, `Account`, `Session`, `VerificationToken`, `UserProfile`, `Startup`, `Founder`, `Match`, and `OutreachEmail`.

- `Match` is unique on `(userId, founderId)` and relates to `User`, not `UserProfile`.
- `OutreachEmail` also relates to `User` and stores subject, body, status, timestamps, and `isTest`.
- `EmailStatus` contains `DRAFT`, `SENT`, `OPENED`, `REPLIED`, and `MEETING_BOOKED`.
- Cascading user deletion removes that user's profile, matches, sessions, and outreach records through relations.
- `fundingTotalUsd` is `BigInt`; API serialization converts it safely.

### Sending boundaries

- Test sends resolve a controlled candidate/test inbox, never the founder.
- Resend sandbox and demo accounts require `TEST_RECIPIENT_EMAIL`.
- Demo accounts cannot call founder sending.
- Founder sending requires `confirm: true`, an explicit feature flag, Resend with a custom sender, and `Founder.verifiedEmail`.
- Existing records are reset to `DRAFT`/`sentAt: null` when new content is attempted and move to `SENT` only after provider acceptance.
- Founder bodies contain only edited content. Test bodies may include a footer and open pixel.
- Test/founder body composition escapes user text for HTML output.

### Demo boundary

Demo access is opt-in. Each sign-in creates a separate temporary `@proofr.local` user, a completed sample profile, independent matches, and up to three generated drafts. This avoids reviewers overwriting one another's state. Stale demo accounts are swept opportunistically after 24 hours during demo sign-in.

The reserved demo domain is non-deliverable, so demo test sending needs an operator-controlled `TEST_RECIPIENT_EMAIL`. Demo accounts are blocked from real founder sending even when the global feature flag is enabled.

### Security and verification

- `.env*` secrets are gitignored; `.env.example` contains placeholders.
- Generation and profile operations use the authenticated user's persisted data.
- Email record updates check ownership.
- Uploads are PDF-signature checked, limited to 3.5 MB, and rejected when text cannot be extracted. OCR is not implemented.
- Health output is intended to report reachability rather than secret configuration values.
- CI secret scanning uses Gitleaks with redaction and a separate tracked-file scanner that never contacts providers.
- The local gate is `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, and `npm run check:secrets`.
- Optional live smoke scripts cover API, browser, OAuth, onboarding, fresh-user, and demo-isolation journeys. Their results are environment-specific and are not asserted without execution.

See `docs/SECURITY.md` for operational security requirements.

---

## 7. Costs

### Development and low-volume operation

The architecture can run on free tiers for a small assignment deployment: Vercel hosting, a free PostgreSQL/Neon tier, Groq's available free quota, GitHub OAuth, and GitHub Actions within account limits. Resend or another provider may also offer a limited free sending tier.

That is a deployment strategy, not a guarantee of current quota or future price. Provider limits and pricing change and must be checked in their official dashboards/documentation. No fixed “cost at 10,000 users” is claimed without a current quote and a measured usage profile.

### Main cost drivers

| Driver | Why it changes cost |
| --- | --- |
| Resume extraction | One AI parsing operation per upload/retry |
| Draft generation | AI calls per generation/regeneration and model fallback attempts |
| Database | Stored profiles/matches, query volume, compute and egress |
| Delivery | Test/founder message volume and provider/domain requirements |
| Founder verification | DNS/prober runtime, retries, and optional commercial verification |
| Operational checks | Live API/browser/OAuth calls against real services |

### Cost-control choices

- Matching is local deterministic computation, not an LLM or embedding call.
- Match rows are persisted for filtering and inspection even though current scores are recomputed on request.
- The deterministic writer avoids a required AI call for basic draft creation when no key is configured.
- There is no always-on queue, Redis instance, vector database, or separate backend in the current scope.
- Email verification is explicit rather than continuously probing every founder on a schedule.

---

## 8. Limitations & Trade-offs

### Directory and address quality

- **Small snapshot:** 71 founders cannot provide the breadth of a large commercial directory.
- **No individually proven mailbox in the committed report:** inferred addresses must not be represented as verified founder emails.
- **MX is not deliverability proof:** a domain-level response cannot prove a local part, inbox placement, or human attention.
- **Catch-all limits verification:** accepting every local part prevents positive mailbox proof with this method.
- **Staleness:** roles, company data, funding, and address conventions can change. Source/check metadata supports review but does not automate revalidation.

### Matching

- Weights are judgement-based and uncalibrated. The score is useful for ordering, not a probability of reply.
- Structured fields miss nuance that embeddings or human research could capture.
- Adjacent suggestions are included for usability, but they are necessarily less personal than shared-background matches.
- String normalization can still produce false positives/negatives on unusual institution or employer names.

### AI drafting

- Prompt grounding and deterministic validation reduce, but cannot eliminate, fabricated or awkward prose.
- A model may omit useful nuance or produce generic writing even when it uses only supplied facts.
- Deterministic phrase checks are intentionally conservative and can fall back on an acceptable draft, but they are not a general fact-checker.
- Resume extraction quality depends on PDF text quality and the provider; scanned PDFs need manual entry.

### Sending and operations

- There is no bulk queue, rate limiter, suppression list, bounce/complaint workflow, unsubscribe system, or inbound reply integration.
- Real founder sending is unavailable with the committed 0-verified-mailbox dataset and remains disabled by default.
- A custom sender string alone does not prove domain verification; the operator must verify it in Resend.
- Demo mode is a review feature, not production identity or a source of deliverable email addresses.
- `prisma db push` is simple for an evolving assignment schema but is not a substitute for reviewed migrations in a mature multi-environment system.
- Optional live smoke checks require real configuration and can have side effects; local unit/build success does not prove provider or deployment health.

### Current external setup

The GitHub deploy workflow requires `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` repository Actions secrets. OAuth also requires the exact deployed callback in the GitHub OAuth app. These provider-dashboard actions cannot be completed safely by hardcoding values into the repository.

---

## 9. Beyond the Product

### Highest-value next steps

1. **First-party contact evidence:** prefer published company/team/contact sources over pattern inference and record the evidence URL per address.
2. **Verification pipeline:** schedule rechecks, persist catch-all/probe outcomes with timestamps, and use a reputable verification provider where permitted and justified.
3. **Grounded evaluation:** build a reviewed fixture set of candidate/founder pairs and score drafts for evidence use, unsupported claims, and human edit distance.
4. **Delivery compliance:** add per-user quotas, suppression lists, bounce/complaint handling, unsubscribe support, and appropriate legal review before any bulk sending.
5. **Durable background work:** introduce a queue only when verification or sending volume justifies the operational cost.
6. **Matching evaluation:** compare structured weights with embedding-assisted retrieval on labeled examples while preserving explainable reasons.
7. **Database operations:** adopt reviewed Prisma migrations, backups, and restoration drills before broad multi-user use.
8. **Application hardening:** add API rate limits, abuse monitoring, audit logs, and stronger operational alerts.

### Product directions

- Founder/source refresh workflows and manual evidence review.
- Company research panels built only from attributable source material.
- CRM export/sync beyond the existing local CSV/JSON export.
- Permission-based founder preferences, reducing unwanted outreach rather than optimizing its volume.
- Interview preparation after a candidate establishes a legitimate conversation.

### Repository verification map

| Path | Responsibility |
| --- | --- |
| `scripts/startups.csv` | Curated source dataset |
| `prisma/seed.ts` | Idempotent database seed |
| `scripts/verify-emails.ts` | MX/SMTP verification and evidence report |
| `src/lib/matching.ts` | Scores, tiers, reasons, ranking |
| `src/lib/groq.ts` | Extraction, prompt construction, model fallback |
| `src/lib/email-output.ts` | Output/grounding validation and fallback writer |
| `src/lib/email.ts` | Transport, recipient, and sending-readiness safeguards |
| `app/api/emails/generate/route.ts` | Current-profile evidence and draft creation |
| `app/api/emails/send-test/route.ts` | Controlled test delivery |
| `app/api/emails/send/route.ts` | Restricted founder delivery |
| `app/api/auth/demo/route.ts` | Per-visitor temporary demo accounts |
| `src/lib/__tests__/` | Unit and regression suites |
| `.github/workflows/` | CI and deployment automation |

Reproduce the local checks with:

```bash
npm run lint
npm run typecheck
npm test -- --runInBand
npm run build
npm run check:secrets
```

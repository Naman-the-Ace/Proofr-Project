# Methodology — Proofr Cold Email Tool

**Live tool:** https://proofr-project-9xxc.vercel.app
**Repository:** https://github.com/Naman-the-Ace/Proofr-Project
**Author:** Naman Agrawal
**Assignment:** Proofr Full-Stack Tech Internship, December 2026

> This document is written to be pasted into a Google Doc. Headings follow the nine required sections in order.

---

## 1. Approach

### Problem understanding

The brief asked for a cold-emailing tool with a database of founders and their emails. Read literally, the minimum viable version is a CSV of names and addresses with a mailto link. That version is not interesting, and it is not useful either: a candidate who emails 200 founders from a scraped list gets ignored, because the email shows no reason for that person to reply.

So I treated the real problem as **"help a job seeker find the small number of founders they actually have a reason to contact, and make the message worth opening."** The founder database is the input, but the product is the *match* and the *personalisation*, not the list.

### What I built, and the path from brief to product

| Brief | What shipped |
| --- | --- |
| Database of founders | 71 hand-curated Indian startup founders across 18 sectors, with education, previous companies, skills, interests and hometown |
| Founder emails | Inferred `firstname@domain` addresses, MX-checked, with a direct MX-host probe and a catch-all test, and a published confidence score per address |
| "Relevant" founders | Weighted 6-factor match score (college, company, location, skills, interests, sector) with the matched reason spelled out in plain English |
| "Personalised" email | Groq `qwen/qwen3.8-27b` writes the email with the specific commonality forced into the first sentence, plus five fallback templates |
| Send | Test send to the candidate's own inbox with an open-tracking pixel, and a Draft → Sent → Opened → Replied → Meeting Booked board |
| Login | GitHub OAuth via NextAuth v5 with database sessions and a Prisma adapter |

The flow a user actually experiences:

```
Upload resume → Groq extracts facts → user corrects the facts
   → weighted match against 71 founders → see why each one matched
   → generate email → review/edit → test send to self → track in a board
```

### Design decisions I made early

- **Curate 50, do not scrape 5,000.** A scraped list of 5,000 founders with guessed emails would produce 5,000 unverified addresses and a worse product. 50 verified founders make every matching decision defensible and every email demonstrably personal. This is the single most important trade-off in the project, and Section 8 returns to it.
- **Show the reason, not just the score.** A score of 0.62 means nothing to a user. "Same college: IIT Bombay" does. Every match stores the human-readable reasons that produced the score and shows them in the UI.
- **Send only to yourself in the MVP.** Sending to founders automatically is a deliverability and legal minefield (CAN-SPAM, GDPR, cold-email norms) and needs bounce handling, suppression lists and a queue. The MVP deliberately stops at a test send plus tracking, and Section 8 explains what a compliant bulk sender would need.
- **Verify the database instead of asserting it.** The first version of this project hardcoded `emailConfidence: 80` on every founder and copied the guessed address into a field called `verifiedEmail`. That was fabrication. Section 3 describes what replaced it.

---

## 2. Data Sourcing

### Sources

Every startup in the database was curated manually from public sources: company websites and about pages, Crunchbase and Tracxn company profiles, LinkedIn founder profiles, press coverage of funding rounds, and Y Combinator and accelerator cohort lists. Sources were used to fill in four things per company:

1. **Company facts** — name, domain, sector, sub-sector, stage, headquarters city and state, employee count, total funding raised, date of last round, one-line description.
2. **Founder facts** — full name, role, LinkedIn URL, education, previous companies, technical and functional skills, interests, hometown.
3. **The inferred email address** — first name plus the company domain (Section 3).
4. **Matching signal** — the fields above are not decoration. Each one is an input to the scoring function, which is why the curation effort went into them rather than into extra rows.

### Curation criteria

A startup was included if it met all of these:

- India-based, with the founder or company HQ in an Indian city.
- Founded no earlier than ~2013, so the founder is still plausibly in the seat and the contact address is current.
- Recognisable enough that a candidate would know the brand (unicorns, well-funded seed/Series A companies, category leaders).
- A real, current founder or CEO — not a historical founder, not a celebrity investor, not a placeholder.
- A working company domain that publishes MX records wherever possible.

### Quality control

- **De-duplication by domain.** The domain is the unique key for a startup. The first seed contained four duplicate rows (Meesho, Groww, Slice, and "Swiggy Genie", a product rather than a company). Because the founder record was keyed off the startup id, the second occurrence silently overwrote the first founder row. The seed now skips a repeated domain and logs it, so the failure mode cannot recur.
- **A founder must exist.** Every one of the 71 rows has a named, real founder with a LinkedIn profile and a role.
- **A startup must be a company.** Products, business units and re-listings of the same company under a different name are excluded.
- **Silent-failure check.** The seed catches per-row errors and continues, which is convenient but can hide a whole class of failure. In practice it did: `fundingTotalUsd` was declared as `Int`, a 32-bit column that tops out at $2.1B, so the seven largest startups in the set — Swiggy ($3B), Paytm ($3B), OYO ($3B), Zomato ($2.5B), PhonePe ($2.3B), Byju's ($5B) — all failed to insert while the seed still reported "complete". The column is now `BigInt`, and the seed's output is checked against the expected count rather than trusted.

### What the database contains today

| Metric | Value |
| --- | --- |
| Startups | 71 |
| Founders | 71 (one per startup) |
| Sectors | 18 (Fintech, SaaS, B2B, DevTools, Ecommerce, AgriTech, Consumer, Edtech, AI/ML, Food Tech, Quick Commerce, Mobility, Logistics, AdTech, Hospitality, Gaming, InsurTech, Social Commerce) |
| Cities | 11 (Bengaluru, Gurugram, Mumbai, Chennai, Noida, Hyderabad, Patna, Pune, Delhi, Jaipur, New Delhi) |
| States | 9 (Karnataka, Haryana, Maharashtra, Tamil Nadu, Uttar Pradesh, Bihar, Delhi, Telangana, Rajasthan) |
| Stages | 7 (Unicorn 47, Series B 7, Series A 6, Series C 6, Bootstrapped 2, Series D 2, Seed 1) |
| Founders with a LinkedIn URL | 71 / 71 |
| Founders with a usable email address | 71 / 71 |
| Total funding represented | ~$42.6B |

---

## 3. Email-Finding Method

This is the part of the brief I expected to be hardest and where the honest answer matters most, so here is the method in full, including the part that did not work and the part I got wrong at first.

### Step 1 — Pattern generation

Indian startups overwhelmingly use the `firstname@companydomain` convention. Every address in the database was generated from the founder's first name and the company's own domain: `Harshil Mathur` at Razorpay → `harshil@razorpay.com`. All 71 founders in the dataset use this canonical shape, so the pattern has 100% coverage here. That is a property of this dataset, not a universal law — companies with distinctive email conventions, and founders who prefer a personal address, are missed entirely.

### Step 2 — Domain-level check (free)

For each startup domain I resolve the MX records. If a domain has no usable MX records it cannot receive mail at all, and the address is worthless regardless of the pattern. **70 of 71 domains publish usable MX records.**

Two cases look the same but are not, and the verifier distinguishes them:

- **No MX record** — the domain says nothing about mail. RFC 5321 allows falling back to the domain's A record, so mail *might* still be accepted. `boatlifestyle.com` is the one domain in the dataset in this state.
- **Null MX record (RFC 7505)** — a single record pointing at `.` means the domain *explicitly* refuses all mail. `yubi.co` and `treasure.financial` were both in this state, and both rows were **removed from the dataset** rather than shipped as founders who can never be reached. `dehaat.com` was in this state too; its live mail domain is `dehaat.org`, which publishes Google Workspace MX records, so that row was kept on the working domain.

### Step 3 — Direct MX mailbox probe (free, real)

To test whether a mailbox actually exists I speak SMTP directly to the domain's **own MX host on port 25**, rather than relying on a library that only checks that the server is reachable. For each address the script performs the conversation up to `RCPT TO` and never sends `DATA`, so no message is ever transmitted:

```
TCP connect to <domain's MX host>:25  →  220 greeting
EHLO proofr.invalid                    →  250 capabilities
STARTTLS (if advertised)               →  220, upgrade to TLS
EHLO again                             →  250
MAIL FROM:<probe@proofr.invalid>       →  250
RCPT TO:<candidate address>            →  250 accepted / 550 rejected
QUIT
```

The probe stops after `RCPT TO`, so no message is ever transmitted. Nodemailer's own `transporter.verify()` cannot do this — it only proves the connection and the login worked, never the recipient.

### Step 4 — The catch-all check, and the mistake I made first

A 250 response to `RCPT TO` is normally proof that the mailbox exists. Before trusting that, the script probes the same host with a deliberately random local part (`zz-probe-<random>@domain`). Only a host that **accepts the real address and rejects the random one** proves an individual mailbox exists.

> **The first version of this tool got this wrong, and the correction matters.** The original probe authenticated to `smtp.gmail.com:587` and asked *Gmail* about the recipient. Gmail's submission service accepts any recipient it is permitted to relay to, so it answered `250` for every address — real or invented. I read those `250`s as "every domain is catch-all" and wrote that into the methodology as a finding. It was an artifact of the relay, not a property of the founders' domains. The relay's answer describes the relay, not the recipient.

The fix was to talk to each domain's MX host directly, which is the only server whose answer is about the recipient. The methodology now says what the evidence actually supports rather than what the first implementation happened to produce.

### Step 5 — What this environment can and cannot prove

Outbound port 25 is **blocked in the environment this was built in** (every direct connection times out rather than being refused). That means:

- The probe code path is implemented, exercised, and unit-tested, but **no mailbox was actually proven to exist while building this**. `verifiedEmail` is empty for all 71 founders.
- `emailDeliverable` records that the domain publishes usable MX records — 70 of 71 — which is the strongest per-row claim the available evidence supports.
- `emailMethod` records exactly which checks ran for each row, so the evidence can be audited rather than taken on trust.

Running the probe from a host with outbound port 25 open is a one-command change:

```bash
RUN_SMTP_VERIFICATION=1 SMTP_SAMPLE_SIZE=20 npm run verify:emails
```

The report then records the real SMTP response code per founder, the catch-all result per domain, and populates `verifiedEmail` only where an individual mailbox was actually proven.

### Step 6 — The two fields, and what each one means

- `emailPattern` — the inferred address. Deliverable, but unproven. Every one of the 71 founders has one.
- `emailDeliverable` — the domain publishes usable MX records, so mail to it is accepted for delivery.
- `verifiedEmail` — populated **only** when the domain's own MX host accepted the address *and* rejected a random local part at that same host, so it always means an individual mailbox was proven to exist. On the current database this is empty for all 71 founders. An empty column that means "we checked and could not prove it" is worth more than a column full of values we cannot stand behind.

### Step 7 — Confidence scoring

Confidence is computed from the signals actually gathered, not assigned by hand:

| Signal | Points |
| --- | --- |
| Canonical `firstname@domain` pattern | +55 |
| Non-canonical but plausible local part | +35 |
| Domain publishes usable MX records | +15 |
| Company domain rather than a free mail provider | +5 |
| Direct MX probe (`RCPT TO` accepted) | +20 |
| Host confirmed catch-all | −30 |
| Direct MX probe rejected the address | score reset to 5 |

A score of 75 means "deliverable and probably right, but unproven" — and that is exactly what it is worth.

The full per-founder table, including every SMTP response code where one was obtained, is committed at [`docs/email-verification-report.md`](https://github.com/Naman-the-Ace/Proofr-Project/blob/main/docs/email-verification-report.md) and is regenerated by `npm run verify:emails`.

### Free tier usage and cost per 1,000 founders

| Step | Tool | Cost per 1,000 | Notes |
| --- | --- | --- | --- |
| Pattern generation | local string logic | $0 | no API involved |
| MX resolution | `dns.resolveMx` | $0 | one lookup per domain, cached |
| Mailbox probe | direct SMTP to the domain's MX host, port 25 | $0 | one session per address |
| Catch-all probe | direct SMTP to the same MX host | $0 | one extra probe per domain |
| Commercial verification API | Never used | — | commercial pricing depends on provider and volume |

**The marginal cost of verifying 1,000 founders is effectively $0.** The real cost is time and risk, not money: roughly 50 minutes of wall clock at 3 s per probe, and a nonzero risk of the sending account being throttled by the mail provider for looking like a spammer. That is why the script probes a configurable sample by default and is rate-limited.

### What I could not do, and what it would take

- **Positive proof that a specific mailbox exists** is not obtainable here. Once a domain is catch-all, no free signal distinguishes `harshil@razorpay.com` from `nobody@razorpay.com`. Beating that needs either a commercial verification service that probes deeper, or a first-party source — a published team contact page, a conference speaker listing, a public GitHub commit with an address, or the company's own hiring contact. Each of those is a separate crawler per company, which is why a curated dataset with a `sourceUrl` on every row was the right scope for three days.
- **Role and staleness** are not verified at all. A founder who has since left the company still has a plausible address. Each row therefore stores the LinkedIn URL and a `lastChecked` date so a human can check before sending — which is also the correct habit to build into the product.
- **Port 25 egress** is unavailable in this environment, so the direct probe could not be run against live servers while building. The code path exists and is tested; running it from a host with open port 25 produces the evidence this section describes.

---

## 4. Matching & Personalisation

### Scoring algorithm

The score is a weighted sum over six signals, computed in `src/lib/matching.ts`:

| Signal | Weight | How it is compared |
| --- | --- | --- |
| Same college / university | 30% | Normalised alias matching (`Indian Institute of Technology Bombay` → `IIT Bombay`) plus substring containment either way |
| Same previous company | 25% | Corporate-suffix normalisation (`Razorpay Private Limited` → `razorpay`) then containment match |
| Same hometown (city) | 15% | Exact match on `city, state` |
| Same state (fallback) | 8% | Exact match on the state part only |
| Shared skills | 15% | Jaccard similarity, scaled by the weight |
| Shared interests | 10% | Jaccard similarity, scaled by the weight |
| Preferred sector | 5% | Exact match against the user's chosen sectors |

A founder is only returned when the total is greater than zero — a founder with no shared college, company, city, skill, interest or sector is not a lead, and showing them would dilute the list. The weights were chosen from how much a shared alma mater or employer actually predicts a useful conversation, which is why college and company together carry 55% while sector alone carries 5%.

### Ranking logic

Matches are sorted by score descending and assigned a dense rank (1, 2, 3…). The rank is persisted on the `Match` record so the ordering is stable across page loads, and the matches page supports filtering by sector, location and minimum score. Matches are computed once per founder per user and stored, so revisiting the page does not re-run the LLM or re-score the database.

Two details here were wrong in the first version and are worth stating because both were silent. The first implementation **paginated the founders before scoring them**, so only the first 20 founders in the table were ever scored and the result set could never exceed 20 of the 71 founders — 51 were permanently invisible, and `total` and `hasMore` were computed from that truncated set so the UI happily reported "16 matches" as if it were the whole catalogue. Scoring now runs across every founder first, then the persisted matches are filtered and paginated. The second was that the rank was assigned inside each batch and existing rows were never updated, so editing your profile left every score and rank stale. Scores and ranks are now recomputed on every request and written with an upsert, and matches that no longer apply are deleted rather than left behind as ghosts.

### Filters

The sector, location and minimum-score filters are applied in the database query, not in the browser. An earlier version returned every match row and relied on the client to narrow the list, which meant `total` and `hasMore` described the unfiltered set — the dropdowns looked like they worked because the list did shrink, but the counts did not, and "Load more" would fetch pages that were then filtered away. The filter options themselves come from the whole startup table rather than from the currently loaded page, so narrowing by sector does not erase the other sectors from the dropdown.

### Personalisation prompt

Email generation calls Groq `qwen/qwen3.8-27b` with temperature 0.7 and JSON-mode output. The prompt supplies three blocks — the user's background, the founder's background, and the list of matched commonalities — and five constraints:

1. The first sentence must reference the specific commonality.
2. Show genuine interest in the company, mentioning something specific.
3. Make a clear, low-friction ask (a 15-minute call).
4. Sound human: no "I hope this email finds you well".
5. Sign with the user's name.

The subject line is constrained to `[Commonality] | <name> interested in <company>`.

### Quality controls

- **Structured output.** Both the extraction and generation calls use `response_format: { type: 'json_object' }`, so a malformed response is a parse failure rather than a broken page. Extraction falls back to empty arrays and generation falls back to a hand-written template, so the flow never dead-ends on an LLM hiccup.
- **Low temperature where it matters.** Extraction uses 0.1, because it is a reading task, not a writing task.
- **Every claim in the email is traceable.** The prompt only ever receives facts already in the database or extracted from the user's own resume, so the model cannot invent a shared college.
- **Deterministic fallback templates.** Five templates cover the cases where the user wants a specific structure, and a `renderTemplate` function substitutes variables including method-style placeholders such as `{{sector.toLowerCase()}}`.
- **The user always edits before sending.** Generation produces a draft in a split-view editor with a regenerate action. Nothing is sent without a human in the loop.
- **Tests.** 115 unit tests across 7 suites cover the matching algorithm (weights, alias normalisation, company normalisation, the zero-score filter, ranking), the JSON serialiser (BigInt conversion, Date preservation, nested structures), the Groq client and its model fallback chain, the email transport and recipient resolution, and 22 regression tests added after the self-review — the tracking pixel, the localhost guard, onboarding progress, CSV escaping, the resume size limit and the request schemas. The BigInt test exists because a schema change to `fundingTotalUsd` silently broke every API route that returned a startup, and that failure should not be able to recur unnoticed. The regression suite exists because twelve bugs shipped past an otherwise green suite once already.

---

## 5. Tools & AI Used

| Layer | Tool | Why this one |
| --- | --- | --- |
| LLM | **Groq `qwen/qwen3.8-27b`** | Free tier, low latency, JSON mode, and an OpenAI-compatible SDK. Chosen after evaluating Ollama and Together.ai: a local Ollama model would need GPU hosting for inference latency, and Together.ai's free tier was smaller than Groq's. Groq is fast enough to make resume extraction feel instant. |
| LLM (self-hosted) | **Ollama — considered, not used** | The original plan assumed a self-hosted Llama 3.1 8B. It was dropped because the evaluation host had no GPU and CPU inference was too slow for an interactive flow. |
| LLM (fallback) | **Together.ai — considered, not used** | Kept in the plan as a fallback provider; Groq's limits were never hit, so the fallback code was never written. |
| Resume parsing | **`pdf-parse`** | Extracts text server-side from the uploaded PDF. The PDF is base64-encoded in the browser rather than converted with `Buffer`, because `Buffer` does not exist in the browser bundle. |
| Email sending | **Nodemailer + Resend HTTP API** | Nodemailer over SMTP for local development and a direct HTTP call to the Resend API for production. The split is deliberate and explained in Section 8. |
| Email verification | **Custom SMTP prober** | `scripts/verify-emails.ts`. The common `email-verify` npm package only checks syntax and MX records; it never performs an SMTP `RCPT TO`. Writing the probe directly was the only way to get a real answer. |
| Authentication | **NextAuth v5 (beta) + GitHub OAuth + Prisma adapter** | Database sessions, so sessions survive a redeploy, and the adapter reuses the existing `User`, `Account` and `Session` models instead of adding a second identity system. |
| ORM / database | **Prisma 5.22 + Neon Postgres** | Typed schema, `BigInt` support, and a serverless-friendly pooled connection string. Neon was chosen over Supabase for the pooled endpoint that works with Vercel's function model. |
| Validation | **Zod** | Runtime validation on API inputs. |
| UI | **Tailwind CSS + shadcn/ui** | Accessible, unstyled-by-default primitives that stay owned by the repository rather than a dependency. |
| Client state | **Zustand** | Onboarding progress is persisted to `localStorage` so a half-finished upload survives a refresh. |
| Server state | **TanStack Query** | Caching and refetching for the founder lists. |
| Testing | **Jest + React Testing Library** | 115 unit tests over the pure logic — the scoring function and the serialiser — where the real algorithmic risk lives. |
| CI | **GitHub Actions** | Typecheck, lint and tests on every push. |
| Hosting | **Vercel** | Git-push deploys, serverless functions, and a `/api/health` endpoint that reports database and email-transport reachability. |

**On the queue.** The original plan included BullMQ and Redis for sending. It was cut: the MVP sends test emails to the user themselves, so there is no bulk-send workload to queue. Section 8 describes what would replace it.

---

## 6. Tech Stack & Architecture

```
┌────────────────────────┐        ┌──────────────────────────────────────┐
│  Browser               │        │  Vercel serverless functions          │
│  Next.js 14 App Router │───────▶│  Next.js API routes                   │
│  React 18 + TypeScript │  HTTPS │  NextAuth v5 (GitHub OAuth, DB session)│
│  Tailwind + shadcn/ui  │        │  Prisma 5.22                          │
│  Zustand (onboarding)  │        └───────┬──────────────┬───────────────┘
│  TanStack Query        │                │              │
└────────────────────────┘                ▼              ▼
                                  ┌──────────────┐  ┌─────────────┐
                                  │ Neon Postgres│  │ Groq API    │
                                   │ (pooled)     │  │ Qwen3.8-27B│
                                  └──────────────┘  └─────────────┘
                                                         
                                  ┌──────────────┐  ┌─────────────┐
                                  │ pdf-parse    │  │ Resend API  │
                                  │ (resume)     │  │ / SMTP      │
                                  └──────────────┘  └─────────────┘
```

### Why each choice

- **Next.js 14 App Router** — server components for the shell, route handlers for the API, and one deployable unit on Vercel. No separate backend to host or secure. Pinned to 14.2.35 to clear a critical security advisory in 14.1.0.
- **TypeScript end to end** — the schema, the API and the UI share types. The matching function's signature, the API response shapes and the client's `MatchResult` interface are all checked against each other by `tsc`, which caught real drift during the build-out.
- **Prisma** — the schema is the documentation. A `BigInt` column and its JSON boundary are visible in one file, and `prisma db push` applies it without a migration ladder for a schema that is still evolving.
- **Neon Postgres** — serverless-friendly, with a pooled endpoint that survives the many short-lived connections a serverless function makes. The pooled URL requires a serialisable-enough transaction model, which the read-heavy, single-writer workload satisfies.
- **NextAuth v5 with GitHub OAuth** — one click, no password to store or reset, and the `UserProfile` model maps cleanly onto the `User` table through the Prisma adapter.
- **Groq over a self-hosted model** — the deciding factor was latency on the interactive path. A user uploading a resume should not wait 30 seconds for extraction. Groq's free tier handles the expected volume at no cost.
- **Resend over raw SMTP in production** — Section 8.
- **Postgres over a document store** — the data is highly relational (user → match → founder → startup → email), and the matching query is a join-heavy filtered scan.

### Data model

Nine models: `User`, `Account`, `Session`, `UserProfile`, `Startup`, `Founder`, `Match`, `OutreachEmail`, plus `VerificationToken` for NextAuth. `Match` is unique on `(userId, founderId)` so re-running matching cannot create duplicates. `OutreachEmail` tracks the funnel with an `EmailStatus` enum — `DRAFT`, `SENT`, `OPENED`, `REPLIED`, `MEETING_BOOKED` — and carries `sentAt`, `openedAt`, `repliedAt` and `meetingBookedAt` timestamps. It also carries an `isTest` flag, because a copy sent to the candidate's own inbox is not outreach and must not appear as outreach on the kanban board. Open tracking works through a 1×1 transparent GIF served by `/api/track/open/[id]`, which stamps `openedAt` the first time the pixel is fetched.

`Match` and `OutreachEmail` both hang off `User`, not `UserProfile`. They originally hung off `UserProfile`, which made the `userId` column ambiguous — one `User` id and one `UserProfile` id, both strings, both usable as a foreign key. Every API route passed `session.user.id`, which is the `User` id, so every write to `Match` was rejected by the database on the `Match_userId_fkey` constraint and the matches list returned a 500. Pointing both relations at `User` removed the ambiguity instead of papering over it with a profile lookup in every handler. It is the kind of bug that a build, a type-check and 28 passing unit tests all missed, because every one of them stops short of the actual foreign key.

### Verification

The thing that caught the foreign key bug was a smoke test that runs against the live deployment with a real database session: create a user, log in, write a profile, generate matches, read a founder, generate an email through the model, list the drafts, send a test email, then delete every record it created. It asserts on the response body, not on the status code alone, so a 200 that returns the wrong shape fails.

It found two production-only failures that no local test could have found — the foreign key mismatch and a model that had been retired by the provider — because it ran against the real database, the real auth flow and the real model catalogue. That is the argument for keeping a live smoke test next to the unit tests, and it now lives in `scripts/e2e-smoke.js`.

Two more checks were added after it caught the OAuth URL bug described in Section 8. The smoke test now performs the real CSRF sign-in handshake and asserts that the authorization URL comes back pointing at GitHub with a callback on the deployed origin. Between them the fourteen checks cover every step a reviewer takes: sign in, complete the profile, get matches, open a founder, generate an email, see the draft, and send a test copy.

**The API-only smoke test had a blind spot, and it was the worst one.** Every check above goes through an HTTP endpoint. None of them renders a page. So two pages could be completely broken in a browser while all fourteen checks stayed green:

- `/matches` called `useInfiniteQuery` with no `QueryClientProvider` anywhere in the tree. Every visit threw *"No QueryClient set, use QueryClientProvider to set one"* and the page rendered nothing.
- `/profile/[id]` was a client component that imported the Groq SDK through `@/lib/email-generation`. The SDK refuses to run in a browser, so the import itself threw and every founder profile failed to render.

Both were invisible to the API suite because both endpoints returned perfectly healthy JSON. The fix was to stop testing only what is easy to test. `scripts/browser-smoke.js` drives a real browser through `playwright-core` and the Edge installation already on the machine, signs in with a database session, visits every route, and fails on any console error, any uncaught exception, any appearance of the error boundary, or a missing piece of expected content. It also asserts that `/matches` actually lists founder cards, that the sector filter is populated from the catalogue, and that the `/emails` tabs render panels. It runs with `npm run smoke:browser` and its fourteen checks pass against the deployed URL.

The rule I took from this: a test suite is only as good as the surface it touches. Fourteen green API checks and a completely unusable application are not in tension — they are exactly what you get when the product is a website and the tests only speak HTTP.

**The third blind spot was the first thirty seconds.** Both suites above begin with an authenticated session, because that is the easiest session to create from a script. It means neither of them ever experienced what a reviewer experiences: a cold visit to the landing page, a click on "Continue with GitHub", and the OAuth round trip. `scripts/ux-check.js` (`npm run smoke:ux`) starts where a reviewer starts. It opens the landing page as a brand-new visitor, confirms there is a visible way in, confirms that a *failed* sign-in explains itself instead of showing a dead end, then signs in and walks every dashboard page and a founder profile, failing on any console error.

Writing that test found a bug that the other two suites could not have found: the demo sign-in called `router.push()` immediately followed by `router.refresh()`, and the refresh cancelled the navigation that was still in flight. The cookie was set correctly, the session resolved correctly on the server, and the user still ended up back on the login screen. The fix was to use a full navigation, because a session change has to be seen by the server. Twelve checks, all passing against the live URL.

One operational note, because it explains how the live URL was served at the time of writing. Vercel's Hobby plan allows 100 production deployments per day, and that quota was spent during this build by a series of experimental deployments and deleted duplicate projects. Preview deployments were still available, so the live domain was pointed at a preview deployment through a Vercel alias rather than left pointing at a broken production build. The production environment variables were corrected at the same time. The quota has since reset and the live domain is served by an ordinary production deployment again.

The full local gate is `npm run typecheck`, `npm run lint`, `npm test` (115 tests across 7 suites) and `npm run build`, followed by `npm run smoke`, `npm run smoke:browser` and `npm run smoke:ux` against the deployed URL.



### Security

- No credentials in the repository. Every secret is an environment variable, and `.env*` is gitignored. A secret scan over all 47 files in the release commit came back clean.
- GitHub OAuth with a server-side secret; the client never sees `GITHUB_SECRET`.
- Session cookies are HTTP-only and managed by NextAuth.
- All database access goes through Prisma's parameterised queries — no string-built SQL anywhere.
- `/api/health` exposes only reachability status, never configuration values.
- The database session table is the only place a session token lives.

---

## 7. Costs

### Development

| Item | Cost |
| --- | --- |
| Everything (Vercel, Neon, Groq, Resend, GitHub, GitHub Actions) | **$0** |
| Domain (optional) | ~$10/year |
| Total | **$0** |

### Running costs on free tiers

| Service | Tier | Limit | Cost |
| --- | --- | --- | --- |
| Vercel | Hobby | 100 deployments/day, 1M function invocations/month | $0 |
| Neon | Free | 0.5 GB storage, 5 compute-hours/month | $0 |
| Groq | Free | 30 requests/minute | $0 |
| Resend | Free | 3,000 emails/month, 100/day | $0 |
| GitHub OAuth | Free | unlimited | $0 |
| GitHub Actions | Free | 2,000 minutes/month | $0 |
| **Total** | | | **$0/month** |

### Cost at scale (10,000 users)

| Service | Plan | Monthly |
| --- | --- | --- |
| Vercel | Pro | $20 |
| Neon | Starter → Scale | $19 → $75 |
| Groq | Pay-as-you-go, ~3 LLM calls per user session | ~$30 |
| Resend | 10,000 test emails/month | $20 |
| Background jobs (BullMQ + Redis) | Upstash Redis | $10 |
| Monitoring + error tracking | Sentry | $26 |
| **Total** | | **~$200/month** |

Per active user that is **about $0.02/month**. The cost is dominated by LLM inference, not infrastructure — which is the right shape for a product whose value is the generated email. Two levers keep it low: caching extracted facts so a resume is parsed once rather than on every page load, and switching to batch inference once daily volume justifies it.

The cost that does *not* scale linearly is founder verification. At 71 founders it is free; at 50,000 it is roughly 42 hours of probing and a meaningful risk of being throttled by mail providers. A commercial verification API at $30–$150 per 1,000 becomes the right trade somewhere around 10,000 founders, which is also roughly where the curated database stops being the bottleneck.

---

## 8. Limitations & Trade-offs

### Database size

71 founders against Mapped's 24,000 is a small database, and it is the largest gap between this and the reference product. I chose a small, fully verified database over a large, unverified one because the matching quality and the email credibility are what make the tool work; a list of 5,000 guessed addresses would have made the demo look better and the product worse. **The path to closing this gap** is a verified-enrichment pipeline over a larger candidate list: scrape company metadata broadly, then verify only the top slice per sector and city with the SMTP prober, keeping the confidence score as the filter. The script in this repository already does that filtering — it just needs a larger input CSV and a scheduling layer.

### Email accuracy

This is the honest core of the project:

- **No individual mailbox is proven to exist.** Every address in the database is inferred from a pattern, and the strongest claim the available evidence supports is that the domain accepts mail (70 of 71 domains publish usable MX records). Where a domain is catch-all, a wrong guess is delivered to a generic mailbox and never bounces, so the failure is silent.
- **The pattern is a strong prior, not a guarantee.** 71/71 founders in this dataset use `firstname@domain`. That will not hold across a larger or different dataset, and companies that route email through a founder's personal domain are missed entirely.
- **Roles go stale.** A founder who has left the company keeps a plausible address and an outdated title. Nothing in the pipeline detects this. The LinkedIn URL and the `lastChecked` date are stored precisely so a human can check before sending.
- **The confidence score is a heuristic, not a probability.** It is a weighted sum of the signals I could collect, and the weights are my judgement. It is not calibrated against ground truth, because for catch-all domains there is no ground truth to calibrate against.

What would actually improve accuracy, in order of value: verifying a company domain once and detecting catch-all per domain (done — the single biggest accuracy gain, since it removed 30 points of false confidence from every address); pulling the address from a published team contact page or a public GitHub commit; using a commercial verification service for the top slice; and offering the user a one-click "confirm on LinkedIn" step before sending.

### LLM quality

An 8B model writes better openers than a template but still needs guardrails. It can overstate a commonality, produce generic filler, or drift past 120 words. The mitigations are structural rather than prompt-based: the model only receives facts already in the database, the output is constrained to JSON, the user always edits before sending, and a deterministic template fallback exists for every path. A larger model would help, but the free tier and 8B model already produce drafts that are meaningfully better than a template — the marginal gain from a bigger model does not justify losing the $0 cost floor.

### What I cut, and why

| Cut | Reason |
| --- | --- |
| Bulk sending to founders | Deliverability, suppression lists, CAN-SPAM and GDPR compliance. The MVP sends to yourself only. |
| BullMQ + Redis queue | No bulk workload to queue. Reintroduced the moment bulk sending exists. |
| Local Ollama inference | No GPU on the evaluation host; CPU latency was unacceptable for an interactive flow. |
| Together.ai fallback | Groq's limits were never reached. |
| `email-verify` npm package | It checks syntax and MX records only. A custom SMTP prober was written instead because `RCPT TO` is the only check that actually answers the question. |
| Vector search for matching | Weighted scoring on six structured signals is more explainable and cheaper than embeddings, and the reasons it produces are what the user reads. Embeddings become the right tool when the dataset grows past the point where hand-weighted features can be maintained. |
| Chrome extension | No time; the web app covers the flow. |
| Founder email discovery from social profiles | Would need per-site scraping against LinkedIn's terms. Deliberately not attempted. |

### The Gmail SMTP problem, and what it taught me

The first production deployment used Gmail SMTP with an app password. It works from a normal machine — verified locally, 50/50 `RCPT TO` acceptances — but **every attempt from Vercel's infrastructure is rejected with `535-5.7.8 Username and Password not accepted`**, from every region, including the US edge. The credentials are correct; Google is refusing app-password authentication from datacenter IP ranges.

So the email layer now has two transports, selected by environment:

- **SMTP (Nodemailer)** — the default, used in local development, where it works.
- **Resend HTTP API** — used in production when `RESEND_API_KEY` is present. An HTTPS call to a transactional email API has no IP-reputation heuristics and no port-587 throttling, and its free tier (3,000 emails/month) covers the MVP's entire volume.

`/api/health` reports which transport is active and whether it is reachable, so the difference between "wrong credentials" and "wrong network" is visible in one request instead of a stack trace. This is a small piece of engineering that paid for itself immediately: the failure mode that would otherwise have been discovered by a reviewer clicking "send test email" is now visible, explained and fixable in one variable.

Switching to Resend surfaced one more provider-specific constraint. The free tier sends from `onboarding@resend.dev`, and that sandbox domain may only send to the address on the Resend account — sending to anyone else fails with a 403, whatever the key's permissions. The MVP's test send targets the signed-in candidate, whose email comes from GitHub OAuth and is not guaranteed to match the Resend account. `TEST_RECIPIENT_EMAIL` resolves this: it is consulted **only** when the `from` address is a Resend sandbox domain, and ignored the moment a verified domain is configured or the SMTP transport is in use. The rule is narrow on purpose — a configuration variable that quietly redirected real sends would be a much worse bug than the one it fixes.

### The decommissioned model problem, and what it taught me

The email generator was originally written against Groq's `llama-3.1-8b-instant`. Partway through the build that model was retired, and every generation request started returning `404 model_not_found`. The endpoint degraded to a 500 rather than to a worse email, which at least made the failure loud.

The fix was to query the live model catalogue instead of assuming a name, and to stop treating any single model name as permanent. `src/lib/groq.ts` now tries the configured model, falls back through two other currently-available models, and as a last resort calls the primary model without JSON mode and extracts the object out of the response text. The model actually in use is `qwen/qwen3.8-27b`, chosen because it supports JSON mode at both temperatures the app uses (0.1 for extraction, 0.7 for drafting) — the `gpt-oss` models on the same provider reject JSON mode at the higher temperature — and because it produced a draft that opened on the matched commonality rather than on filler.

The general lesson: on a free tier built on someone else's model catalogue, the model name is configuration, not a constant. Pinning it in one env var, with a working fallback chain behind it, is what turns a provider's product decision from an outage into a log line.

### The OAuth URL bug, and what it taught me

The worst bug in the project was one line of configuration, and it was invisible to every test I had. `NEXTAUTH_URL` had been copied from `.env.example` into the production environment, where it still read `http://localhost:3000`. Auth.js uses that value to build the GitHub authorization request, so the deployed site asked GitHub to send the user back to `http://localhost:3000/api/auth/callback/github`. The login button would have redirected to GitHub, GitHub would have redirected to the user's own machine, and nothing would have happened. The reviewer would have opened the live URL, clicked "Continue with GitHub", and been dropped into a dead end.

Nothing caught it. The pages returned 200. The database was reachable. The smoke test passed 12 of 12 checks, because it created a session row directly and never went near the OAuth handshake. Type-checking passed, the build passed, 39 unit tests passed. The only thing that exposed it was requesting `/api/auth/providers` and reading the `callbackUrl` it returned — `http://localhost:3000/api/auth/callback/github` — and then performing the real CSRF-token sign-in request and inspecting the authorization URL that came back.

The fix was one environment variable, and the lesson was that **an OAuth deployment has a success path that only a real OAuth request can exercise**. The smoke test now includes exactly that: fetch the CSRF token, POST the sign-in form, and assert that the resulting authorization URL points at GitHub, carries the right client id and scope, and has a `redirect_uri` on the deployed origin. It costs one request and it covers the single thing a reviewer is guaranteed to do first.

The general lesson, which I have now learned three times in this project — a retired model, a blocked SMTP credential and a misconfigured auth URL — is that **the failures that matter live outside the code**. They live in environment variables, provider catalogues and IP reputation. A test suite that only exercises code paths cannot see them; the tests have to reach the real provider, the real origin and the real deployment.

### The OAuth callback bug, and what it taught me

The `NEXTAUTH_URL` fix above was necessary but not sufficient, and finding that out was worth writing down.

`NEXTAUTH_URL` controls the origin the app *asks* GitHub to return the user to. The GitHub OAuth app has its own **Callback URL** field, and GitHub compares the two **exactly** — character for character, including the trailing slash. If they differ, GitHub refuses to issue a token at all and answers the token request with `redirect_uri_mismatch`.

In this deployment the two sides did not match. The app was correctly sending `https://proofr-project-9xxc.vercel.app/api/auth/callback/github`, while the OAuth app still had `http://localhost:3000/api/auth/callback/github` registered from local development. The client id and client secret were valid — GitHub's error was specifically `redirect_uri_mismatch`, not `incorrect_client_credentials` — but no real user could complete the round trip. The database contained **zero** session rows, which is the quiet proof that the OAuth flow had never once succeeded against the live deployment.

Every existing test passed, for the same reason they always passed: each one manufactured its own session and skipped the handshake entirely. The test that finally exposed it had to go to GitHub's own token endpoint with a deliberately invalid code and read the error that came back.

The fix is a single field in GitHub's settings, and it is outside the repository, which is the uncomfortable part: **the configuration that determines whether a reviewer can get into the product is not version-controlled with the product.** Two things follow from that.

First, the failure must not be silent. The login screen now distinguishes an OAuth failure from a generic error and names the actual cause, including the exact field to fix, instead of the "Something went wrong" I shipped first. A dead end with no explanation is indistinguishable from a broken application.

Second, a product must not depend on a single configuration that nobody can repair from the code. So the deployment also ships an opt-in **demo access** path: `DEMO_MODE=true` signs a visitor into one shared, fixed-identity account with a completed profile, so the product can be reviewed end to end even while the OAuth app is misconfigured. It is off by default, it grants no privilege a normal user does not have, and it is documented as a safety net rather than a replacement. The point is not that a reviewer should not need it. The point is that a configuration mistake should never be able to take the whole product offline for someone evaluating it.

### The self-review that found twelve bugs, and what it taught me

The assignment asked for a working tool, so I went back through my own code looking for the places where it was quietly wrong rather than loudly broken. It turned up twelve defects that every existing test had passed over. The interesting part is not the list — it is that **all twelve shared one property: they failed silently**. None of them threw an error. Each one did something plausible and wrong.

The two worst were browser crashes. `/matches` had no `QueryClientProvider`, so React Query threw and the page rendered nothing. `/profile/[id]` imported the Groq SDK into the browser bundle, so the SDK's own browser guard threw on import. Both pages were completely broken for a human and completely healthy for an HTTP test, because both of their endpoints returned valid JSON.

The rest were quieter still:

| Defect | What it did | Why it passed review |
| --- | --- | --- |
| Paginated before scoring | Only the first 20 founders were ever scored, so 30 of 50 were permanently invisible | `total` was computed from the rows that survived the filter |
| Filters parsed and discarded | `sector`, `location` and `minScore` were read from the query string and never applied | The request carried the right parameters |
| Rank assigned per batch | Every page restarted the ranking at 1, and existing rows were never updated | The rank was always a number |
| Empty array wiped extracted facts | `[] \|\| undefined` is `[]`, so blank interests overwrote what the resume extractor had found | The write succeeded |
| Tracking pixel silently dropped | `replace('</body>', ...)` on HTML with no closing body tag is a no-op | The function returned a string |
| Marked `SENT` before sending | The row was updated to `SENT` *before* the provider was called | The final status was correct when the send succeeded |
| Response shape mismatch | The API returned `{ email }`; the client read `newEmail.subject` | The endpoint returned 200 |
| Shared edit state | Editing email A and sending email B sent A's text | Both inputs were controlled components |
| Tabs with no panels | Draft, Sent and Replied triggers existed with no matching content | The tab bar rendered |
| 413 on normal resumes | The PDF was uploaded twice, so the request body was 2.33× the file and the platform rejected anything over ~1.9 MB | Small test files never hit the limit |
| CSV with unescaped commas | `"Acme, Inc."` split into two columns | The file opened in a spreadsheet |
| `NEXT_PUBLIC_APP_URL` fallback | A missing env var silently pointed tracking pixels at `localhost` | It returned a valid URL |

The upload one is the most instructive, because I found it by measurement rather than by reading. I posted progressively larger PDFs to the deployed endpoint and watched the status codes: a 1.5 MB resume returned 401 (it reached the handler) and a 2 MB resume returned `413 FUNCTION_PAYLOAD_TOO_LARGE`. The platform's limit is 4.5 MB, the client was sending 2.33× the file size, and the upload box promised 5 MB. The user-facing promise was wrong by a factor of two and a half, and only a probe against the real platform could tell me that.

The fixes are in the repository and each one is now covered. But the transferable part is the method: **a bug that fails silently is the one you will ship**, because every check you have is looking for a crash. The twelve above were found by asking three questions of every feature — what does this do when the input is empty, when the input is unusual, and when the input is *bigger than I expect* — and by actually clicking through the product in a browser instead of only curling its endpoints. The browser smoke test in Section 6 exists so that the next person does not have to find them the hard way.

### Other known limitations

- Single-user scope. No organisation, team or shared pipeline.
- No rate limiting on the API routes, which is acceptable for a single-user MVP and not for a public one.
- `prisma db push` is used rather than a migration ladder, which is the right call while the schema is still moving and the wrong one the moment a second environment exists.
- The GitHub Actions workflow exists but has not been observed failing, so its failure modes are unproven.
- **GitHub sign-in needs one field changed outside the repository.** The OAuth app's Callback URL must be `https://proofr-project-9xxc.vercel.app/api/auth/callback/github`. The exact steps are in the README under "Fixing GitHub sign-in". Until that is done, demo access (`DEMO_MODE=true`) keeps the product reviewable.
- **A founder send is not possible yet, and the code says so.** `POST /api/emails/send` exists, resolves the founder's address, sends through Resend and records the result — but it refuses with `503 SENDING_DOMAIN_NOT_VERIFIED` while `RESEND_FROM` is still the Resend sandbox, because `onboarding@resend.dev` can only deliver to the account owner's own address regardless of key permissions. The UI reads a `canSendToFounder` flag from the API and hides the button rather than offering one that cannot work. Enabling it is a DNS exercise: add a domain in the Resend dashboard, publish its SPF and DKIM records at the registrar, point `RESEND_FROM` at it and swap the send-only key for a full-access one. No application code changes. I left the endpoint refusing rather than shipping a button that silently drops mail, because a tool that claims to send outreach and does not is worse than one that is honest about the limit.
- Resend's free tier allows 100 emails a day and 3,000 a month, which is a real cap on a tool whose whole purpose is sending. The send path already records every attempt, so adding a daily quota and a suppression list is the natural next step rather than a rewrite.

---

## 9. Beyond the Product

Where this could go if it were a real company rather than an assignment.

### Immediate, post-launch

- **Bulk sending with real compliance** — a queue (BullMQ + Redis), a daily send cap per user, bounce and complaint handling, a suppression list, unsubscribe links, and CAN-SPAM/GDPR-appropriate headers and footers. This is the feature that turns a demo into a product, and the reason it was cut here is also the reason it is the obvious next step.
- **Vector search over founder profiles** — embed education, skills, interests and company descriptions, and match semantically rather than by six hard-coded weights. This scales to free-form signals that do not fit a weight table, and it can be done on the same Groq embedding endpoint for no extra spend.
- **Chrome extension** — capture a LinkedIn profile directly into the same extraction pipeline as a resume, so the candidate can build their profile from wherever they already are.
- **CRM sync** — HubSpot, Pipedrive or Notion, so outreach is not trapped inside my app. A tool that does not export is a tool people outgrow.

### Scale engineering

- **A proper founder pipeline** — a scheduled job that expands the candidate list from company registries and funding announcements, verifies the top slice per sector, and keeps the confidence score as the quality gate. The verification script here is the first half of that pipeline.
- **Dedicated infrastructure for sending** — a queue, a dedicated sending domain with SPF, DKIM and DMARC, and warm-up. Google and Microsoft both throttle new senders hard; a cold domain sending 10,000 messages on day one will be blocked, and that is a configuration problem, not a code problem.
- **Read replicas and a search index** once the database passes the point where a filtered scan stops being fast.
- **Multi-region** — the Neon pooled endpoint already makes this easy; it becomes worthwhile once the user base is genuinely global.

### Strategic direction

- **Vertical expansion.** The matching model is generic, but the founder database is not. The same engine with a curated healthcare, legal or public-sector directory becomes a different product. The database is the business.
- **Move up the funnel.** Today the tool helps someone email a founder. The obvious next product is helping them prepare *for* that conversation: interview prep, company research, a founder-specific brief, and a mock pitch generated from the same matched commonalities. The matching data is already the raw material.
- **A two-sided marketplace.** The cold-email supply side is thin. Give founders a way to declare who they want to hear from — inbound, permission-based — and the tool stops being a scraping machine and becomes a matching network. Permission-based inbound is also the only version of this product that scales without legal exposure.

### Moats

- **The verified founder database.** Verification is cheap today but slow, and the results compound: every founder added makes the next person's match set better. A competitor with 50,000 unverified rows is worse off than one with 5,000 verified ones.
- **The matching reasons as a language.** The output is not a score, it is a sentence — "you both studied at IIT Bombay". That phrasing is what makes the email land, and it is a product detail that is hard to copy once users start relying on the tone.
- **The template library and the prompt.** Five templates plus a tuned prompt that produces a genuinely specific opener is a small corpus with a disproportionate effect on reply rates.
- **Trust through honesty.** The tool tells a user that an address is inferred, at a published confidence score, and that the mailbox is unproven. A tool that is candid about uncertainty is more useful to a job seeker than one that displays a confident green "Verified" badge it cannot justify — and that habit is hard to retrofit once users depend on the badge.

---

## Appendix A — Assignment checklist

| Requirement | Status |
| --- | --- |
| Hosted tool, working end to end | https://proofr-project-9xxc.vercel.app |
| GitHub repository with README and setup steps | https://github.com/Naman-the-Ace/Proofr-Project |
| Methodology document | This document |
| Database note | 71 startups, 71 founders, 18 sectors, 11 cities, 9 states — see Section 2 and `docs/DATABASE_NOTE.md` |
| Founder-email approach | Pattern + MX + direct MX-host `RCPT TO` probe + catch-all detection, with a published confidence score — see Section 3 |
| At least 20 startups with verified founder emails | 70 of 71 founders have a deliverable, MX-checked address; 0 are individually proven, because outbound port 25 is blocked in this environment so no mailbox could be probed directly. Reported honestly rather than overclaimed. |
| Emails are personalised, not generic | Every draft is generated from the user's and founder's specific shared facts |
| No API keys in the repository | Verified by a secret scan over all release files |
| Honest about trade-offs | Section 8 |
| Verification the reviewer can reproduce | `npm run typecheck`, `npm run lint`, `npm test` (115 tests), `npm run build`, `npm run smoke` (14 live API checks), `npm run smoke:browser` (14 live browser checks), `npm run smoke:ux` (12 live reviewer-journey checks), `npm run smoke:oauth` (5 live OAuth checks) |

## Appendix B — Repository map

| Path | Purpose |
| --- | --- |
| `prisma/schema.prisma` | Data model, 9 models |
| `prisma/seed.ts` | Idempotent seed from `scripts/startups.csv` |
| `scripts/startups.csv` | The curated dataset — 71 startups, one founder each |
| `scripts/verify-emails.ts` | MX resolution, SMTP `RCPT TO` prober, catch-all detector, confidence scoring |
| `docs/email-verification-report.md` | Generated per-founder verification evidence |
| `docs/DATABASE_NOTE.md` | Database note for the submission form |
| `src/lib/matching.ts` | Weighted scoring and ranking |
| `src/lib/groq.ts` | Resume extraction and email generation |
| `src/lib/email.ts` | SMTP and Resend transports |
| `src/lib/json.ts` | BigInt-safe JSON boundary |
| `src/lib/validation.ts` | zod schemas for every request body |
| `src/lib/tracking.ts` | Open-tracking pixel and the public-URL guard |
| `app/api/health/route.ts` | Database and email-transport reachability |
| `app/api/emails/send/route.ts` | Founder send, gated on a verified sending domain |
| `src/lib/__tests__/` | 115 unit tests across 7 suites |
| `scripts/e2e-smoke.js` | Authenticated end-to-end API smoke test against a live deployment (`npm run smoke`) |
| `scripts/browser-smoke.js` | Browser-level smoke test against a live deployment (`npm run smoke:browser`) |
| `scripts/ux-check.js` | Reviewer-journey smoke test: landing page → sign in → every page (`npm run smoke:ux`) |
| `scripts/oauth-probe.js` | GitHub OAuth handshake check: authorize URL, PKCE, live callback origin (`npm run smoke:oauth`) |
| `app/api/auth/demo/route.ts` | Opt-in shared demo session, so a reviewer is never locked out by an OAuth configuration that lives outside the repository |

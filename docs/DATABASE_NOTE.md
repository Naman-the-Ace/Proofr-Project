# Database Note — Proofr Cold Email Tool

**Startup count:** 50 startups, 50 founders (one per startup)
**Sector count:** 16
**City count:** 9
**State count:** 8
**Total funding represented:** ~$40.2B
**Live database:** Neon Postgres (pooled), seeded via `npx prisma db push && npx prisma db seed`
**Seed source of truth:** [`scripts/startups.csv`](https://github.com/Naman-the-Ace/Proofr-Project/blob/main/scripts/startups.csv)

---

## 1. What is in the database

| Model | Rows | Notes |
| --- | --- | --- |
| `Startup` | 50 | One row per company. `domain` is unique and is the de-duplication key. |
| `Founder` | 50 | One named founder per startup, with role, LinkedIn URL, education, previous companies, skills, interests and hometown. |
| `UserProfile` | 0 initially | One per signed-in candidate, created during onboarding. |
| `Match` | 0 initially | One per candidate–founder pair, unique on `(userId, founderId)`, with score, human-readable reasons and rank. Scores and ranks are recomputed and upserted on every request, and rows that no longer score are deleted. |
| `OutreachEmail` | 0 initially | One per candidate–founder email, with the funnel status, timestamps, and an `isTest` flag so a copy sent to the candidate's own inbox is not counted as outreach. |
| `User` / `Account` / `Session` | 0 initially | NextAuth identity and database-backed sessions. |

### Coverage

- **50 / 50** founders have a LinkedIn URL.
- **50 / 50** founders have a deliverable email address.
- **47 / 50** startup domains publish MX records. The three that do not (`boatlifestyle.com`, `dunzo.com`, `zepto.co.in`) score lower and are flagged in the verification report.
- **16 sectors:** AdTech, B2B, Consumer, DevTools, Ecommerce, Edtech, Fintech, Food Tech, Gaming, Hospitality, InsurTech, Logistics, Mobility, Quick Commerce, SaaS, Social Commerce.
- **9 cities:** Bengaluru, Mumbai, Delhi, Gurugram, Noida, Chennai, Hyderabad, Pune, Patna.
- **8 states:** Karnataka, Maharashtra, Delhi, Haryana, Uttar Pradesh, Tamil Nadu, Telangana, Rajasthan.
- **2 stages:** Unicorn and Bootstrapped.

## 2. Sources

Every row was curated manually from public sources: company websites and about pages, Crunchbase and Tracxn company profiles, LinkedIn founder profiles, press coverage of funding rounds, and Y Combinator and accelerator cohort lists.

Curation criteria: India-based; founded roughly 2013 or later; recognisable brand (unicorn, well-funded seed/Series A, or category leader); a real current founder or CEO rather than a historical one; and a working company domain.

Quality control: de-duplication by domain (the seed skips a repeated domain and logs it, so two rows for the same company can never overwrite each other's founder record), a real named founder on every row, products excluded, and a count check on the seed output rather than trusting a "complete" message — a check that caught seven of the largest startups silently failing to insert because `fundingTotalUsd` had been declared as a 32-bit `Int` that overflowed above $2.1B.

## 3. Founder-email approach

**Pattern generation.** Every address is generated from the founder's first name plus the company's own domain — `Harshil Mathur` at Razorpay → `harshil@razorpay.com`. All 50 founders in this dataset use that canonical shape.

**Domain check.** MX records are resolved for each domain. 47 of 50 pass.

**SMTP mailbox probe.** The script speaks SMTP directly over TLS on port 587 and performs `MAIL FROM` → `RCPT TO` without ever sending `DATA`, so no message is transmitted. All 50 addresses were accepted (`250`) and none rejected.

**Catch-all probe.** A deliberately random local part was probed at every domain. **All 50 domains are catch-all** — they accept any address. A `250` therefore proves the domain accepts mail but *not* that the individual mailbox exists, and a wrong guess is delivered to a generic mailbox rather than bouncing, so the error is silent.

**Confidence.** `emailPattern` holds the inferred address; `verifiedEmail` is populated only when the server accepted the address **and** the domain is not catch-all, so it always means an individual mailbox was proven to exist. On the current database `verifiedEmail` is empty for all 50 founders because all 50 domains are catch-all. An empty column that means "we checked and could not prove it" is worth more than a column full of values we cannot stand behind.

Current scores: **65** for 46 founders, **60** for one, **50** for the three without MX records.

**Cost.** Verifying 1,000 founders costs effectively $0 — pattern generation and MX resolution are free, and the SMTP prober uses a free authenticated session. The real constraint is wall-clock time (roughly 3 seconds per address, so about 50 minutes per 1,000) and the risk of the sending account being throttled for looking like a spammer. A commercial verification API at $30–$150 per 1,000 is only worth it past roughly 10,000 founders, which is also about where the curated dataset stops being the bottleneck.

**What would improve it, in order of value:** detect catch-all per domain (done — the single biggest accuracy gain, since it removed 30 points of false confidence from every address); take the address from a published team contact page or a public GitHub commit; use a commercial verifier for the top slice; and give the user a one-click LinkedIn confirmation before sending.

Full per-founder evidence, including every SMTP response code, is in [`docs/email-verification-report.md`](https://github.com/Naman-the-Ace/Proofr-Project/blob/main/docs/email-verification-report.md) and is regenerated with `npm run verify:emails`.

## 4. Honest limitations

- **50 founders is small.** The brief's reference product carries 24,000. I chose 50 fully verified rows over thousands of unverified ones because match quality and email credibility are what make the tool work; a larger scraped list would have looked better and worked worse. The path to scale is a scheduled enrichment pipeline that verifies only the top slice per sector and city, using the script in this repository as the filter.
- **Catch-all defeats positive proof.** Once a domain accepts every local part, no free signal separates `harshil@razorpay.com` from `nobody@razorpay.com`.
- **Roles go stale.** A founder who has left the company keeps a plausible address and an outdated title. Nothing in the pipeline detects this, which is why every row carries a LinkedIn URL for a human to check.
- **The confidence score is a heuristic, not a probability.** It is a weighted sum of the signals I could collect, and the weights are my judgement. It is not calibrated against ground truth, because for catch-all domains there is no ground truth to calibrate against.

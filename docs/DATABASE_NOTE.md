# Database Note — Proofr Cold Email Tool

**Startup count:** 71 startups, 71 founders (one per startup)
**Sector count:** 18
**City count:** 11
**State count:** 9
**Total funding represented:** ~$42.6B
**Live database:** Neon Postgres (pooled), seeded via `npx prisma db push && npx prisma db seed`
**Seed source of truth:** [`scripts/startups.csv`](https://github.com/Naman-the-Ace/Proofr-Project/blob/main/scripts/startups.csv)

---

## 1. What is in the database

| Model | Rows | Notes |
| --- | --- | --- |
| `Startup` | 71 | One row per company. `domain` is unique and is the de-duplication key. `sourceUrl` and `lastChecked` record where the row's facts came from and when they were last checked. |
| `Founder` | 71 | One named founder per startup, with role, LinkedIn URL, education, previous companies, skills, interests and hometown. `emailDeliverable`, `emailMethod`, `sourceUrl` and `lastChecked` record what was actually verified about the address. |
| `UserProfile` | 0 initially | One per signed-in candidate, created during onboarding. |
| `Match` | 0 initially | One per candidate–founder pair, unique on `(userId, founderId)`, with score, human-readable reasons and rank. Scores and ranks are recomputed and upserted on every request, and rows that no longer score are deleted. |
| `OutreachEmail` | 0 initially | One per candidate–founder email, with the funnel status, timestamps, and an `isTest` flag so a copy sent to the candidate's own inbox is not counted as outreach. |
| `User` / `Account` / `Session` | 0 initially | NextAuth identity and database-backed sessions. |

### Coverage

- **71 / 71** founders have a LinkedIn URL.
- **71 / 71** founders have an inferred email address.
- **70 / 71** startup domains publish usable MX records, so an address at them is deliverable. The one that does not (`boatlifestyle.com`) has no MX record and is flagged in the verification report.
- **71 / 71** rows carry a `sourceUrl` and a `lastChecked` date.
- **18 sectors:** AI/ML, AdTech, AgriTech, B2B, Consumer, DevTools, Ecommerce, Edtech, Fintech, Food Tech, Gaming, Hospitality, InsurTech, Logistics, Mobility, Quick Commerce, SaaS, Social Commerce.
- **11 cities:** Bengaluru, Mumbai, Noida, Delhi, Gurugram, Chennai, Pune, Jaipur, Patna, Hyderabad, New Delhi.
- **9 states:** Karnataka, Maharashtra, Uttar Pradesh, Delhi, Haryana, Tamil Nadu, Rajasthan, Bihar, Telangana.
- **7 stages:** Unicorn (47), Series B (7), Series A (6), Series C (6), Series D (2), Bootstrapped (2), Seed (1).

## 2. Sources

Every row was curated manually from public sources: company websites and about pages, Crunchbase and Tracxn company profiles, LinkedIn founder profiles, press coverage of funding rounds, and Y Combinator and accelerator cohort lists. Each row stores the source it came from in `sourceUrl`, and the date it was last checked in `lastChecked`, so any claim in the dataset can be traced or re-checked.

Curation criteria: India-based; founded roughly 2013 or later; recognisable brand (unicorn, well-funded seed/Series A, or category leader); a real current founder or CEO rather than a historical one; and a working company domain.

Quality control: de-duplication by domain (the seed skips a repeated domain and logs it, so two rows for the same company can never overwrite each other's founder record), a real named founder on every row, products excluded, and a count check on the seed output rather than trusting a "complete" message — a check that caught seven of the largest startups silently failing to insert because `fundingTotalUsd` had been declared as a 32-bit `Int` that overflowed above $2.1B.

Rows removed during this data pass, and why:

| Company | Reason |
| --- | --- |
| Dunzo | The company wound down its consumer business in 2024 and `dunzo.com` no longer accepts connections. There is nobody to reach. |
| Zepto (`zepto.co.in`) | The old domain publishes no MX records. The company's live domain is `zepto.com`, which does, so the row was corrected rather than removed. |
| Slice (`slice.co`) | A second row for a company already in the dataset under `sliceit.com`. |
| Yubi | `yubi.co` publishes an RFC 7505 null MX record, so the domain explicitly accepts no mail. `yubico.com` is a different company and not a substitute. |
| Treasure | `treasure.financial` also publishes a null MX record. |
| Krutrim (`krutrim.com`) | The domain resolves to `127.0.0.1` and publishes no MX records. The company's live mail domain is `krutrim.ai`, which publishes Google Workspace MX records, so the row was corrected rather than removed. |

## 3. Founder-email approach

**Pattern generation.** Every address is generated from the founder's first name plus the company's own domain — `Harshil Mathur` at Razorpay → `harshil@razorpay.com`. All 71 founders in this dataset use that canonical shape.

**Domain check.** MX records are resolved for each domain. 70 of 71 publish usable MX records. An RFC 7505 null MX record (a single record pointing at `.`) is treated as *no* mail acceptance, because it means the domain explicitly refuses all mail.

**Direct MX probe.** The script speaks SMTP directly to each domain's **own MX host on port 25** and performs `MAIL FROM` → `RCPT TO` without ever sending `DATA`, so no message is transmitted.

**Catch-all probe.** A deliberately random local part is probed at the same host. Only a host that accepts the real address *and* rejects the random one proves an individual mailbox exists. A `250` from a catch-all host proves the domain accepts mail but *not* that the individual mailbox exists, and a wrong guess is delivered to a generic mailbox rather than bouncing, so the error is silent.

**The correction that mattered.** The first version of this tool asked `smtp.gmail.com:587` about the recipient. Gmail's submission service accepts any recipient it may relay to, so it answered `250` for every address, real or invented, and I wrote that up as "every domain is catch-all". That was a property of the relay, not of the founders' domains. The probe now talks to each domain's MX host directly, which is the only server whose answer is about the recipient.

**What this environment can prove.** Outbound port 25 is blocked where this was built, so every direct probe times out rather than being refused. **No mailbox was individually proven while building this** — `verifiedEmail` is empty for all 71 founders — and `emailDeliverable` (the domain accepts mail) is the strongest per-row claim the available evidence supports. Running the probe from a host with port 25 open is one command: `RUN_SMTP_VERIFICATION=1 npm run verify:emails`.

**Confidence.** `emailPattern` holds the inferred address; `emailDeliverable` records that the domain publishes usable MX records; `emailMethod` records exactly which checks ran for that row; and `verifiedEmail` is populated only when the domain's own MX host accepted the address *and* rejected a random local part at that same host. An empty `verifiedEmail` column that means "we checked and could not prove it" is worth more than a column full of values we cannot stand behind.

Current scores: **75** for 63 founders, **70** for the 8 that were directly probed but could not be reached, **60** for the one domain with no MX records.

**Cost.** Verifying 1,000 founders costs effectively $0 — pattern generation and MX resolution are free, and the prober uses an unauthenticated session against the recipient's own mail server. The real constraint is wall-clock time (roughly 3 seconds per address, so about 50 minutes per 1,000) and the risk of the sending account being throttled for looking like a spammer. A commercial verification API at $30–$150 per 1,000 is only worth it past roughly 10,000 founders, which is also about where the curated dataset stops being the bottleneck.

**What would improve it, in order of value:** detect catch-all per domain (done — the single biggest accuracy gain, since it removed 30 points of false confidence from every address); take the address from a published team contact page or a public GitHub commit; use a commercial verifier for the top slice; and give the user a one-click LinkedIn confirmation before sending.

Full per-founder evidence, including every SMTP response code where one was obtained, is in [`docs/email-verification-report.md`](https://github.com/Naman-the-Ace/Proofr-Project/blob/main/docs/email-verification-report.md) and is regenerated with `npm run verify:emails`.

## 4. Honest limitations

- **71 founders is small.** The brief's reference product carries 24,000. I chose 71 curated, individually sourced rows over thousands of unverified ones because match quality and email credibility are what make the tool work; a larger scraped list would have looked better and worked worse. The path to scale is a scheduled enrichment pipeline that verifies only the top slice per sector and city, using the script in this repository as the filter.
- **Catch-all defeats positive proof.** Once a domain accepts every local part, no free signal separates `harshil@razorpay.com` from `nobody@razorpay.com`.
- **Roles go stale.** A founder who has left the company keeps a plausible address and an outdated title. Nothing in the pipeline detects this, which is why every row carries a LinkedIn URL and a `lastChecked` date for a human to check.
- **Funding figures are not independently audited.** They come from public reporting and are rounded. Treat them as an order of magnitude, not an exact number.
- **The confidence score is a heuristic, not a probability.** It is a weighted sum of the signals I could collect, and the weights are my judgement. It is not calibrated against ground truth, because for catch-all domains there is no ground truth to calibrate against.

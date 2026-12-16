# Database Note — Proofr Cold Email Tool

- **Dataset:** 71 startups and 71 founders (one per startup)
- **Coverage:** 18 sectors, 11 cities, 9 states
- **Funding represented:** approximately $42.6B, rounded and not independently audited
- **Database:** PostgreSQL; Neon pooled hosting is the documented deployment option
- **Seed source of truth:** [`scripts/startups.csv`](../scripts/startups.csv)

## 1. Data model and setup

Apply the schema and seed the dataset with:

```bash
npm run db:push
npm run db:seed
```

The project currently uses `prisma db push`, not a migration ladder. Review and back up shared databases before applying schema changes.

| Model | Initial directory data | Notes |
| --- | --- | --- |
| `Startup` | 71 rows | Unique domain, company facts, source/check metadata |
| `Founder` | 71 rows | One named founder per startup, profile fields, email-evidence fields |
| `UserProfile` | None until onboarding | One per candidate |
| `Match` | None until matching | Unique on `(userId, founderId)`; current scores/reasons/ranks are recomputed and upserted on each matches request |
| `OutreachEmail` | None until drafting | Draft/funnel content, timestamps, and `isTest` |
| `User` / `Account` / `Session` | None until sign-in | NextAuth identity and database sessions |

The schema also includes `VerificationToken`. In total, Prisma defines nine models plus `EmailStatus`.

## 2. Coverage and sourcing

- 71/71 founders have a LinkedIn URL.
- 71/71 founders have an inferred email address.
- 70/71 startup domains publish usable MX records in the committed verification report.
- 0/71 individual founder mailboxes are proven in that report.
- The 18 sectors are AI/ML, AdTech, AgriTech, B2B, Consumer, DevTools, Ecommerce, Edtech, Fintech, Food Tech, Gaming, Hospitality, InsurTech, Logistics, Mobility, Quick Commerce, SaaS, and Social Commerce.
- The 11 cities are Bengaluru, Mumbai, Noida, Delhi, Gurugram, Chennai, Pune, Jaipur, Patna, Hyderabad, and New Delhi.
- The 9 states are Karnataka, Maharashtra, Uttar Pradesh, Delhi, Haryana, Tamil Nadu, Rajasthan, Bihar, and Telangana.
- The 7 stage labels are Unicorn (47), Series B (7), Series A (6), Series C (6), Series D (2), Bootstrapped (2), and Seed (1).

Rows were curated from public company/founder profiles, company sites, funding coverage, and accelerator/company directories. `sourceUrl` and `lastChecked` preserve provenance/recheck metadata. This is a snapshot, not a live crawler; roles, company details, and contact conventions can become stale.

Startup domains are unique, preventing duplicate company rows from overwriting one another. Funding uses Prisma `BigInt` so large values do not overflow a 32-bit integer. Funding figures come from public reporting, are rounded, and are not independently audited.

## 3. Founder-email approach

### Pattern inference

Each current address uses `firstname@company-domain`. All 71 rows have this canonical pattern. That is a heuristic and does not prove a mailbox exists.

### MX evidence

The verifier resolves each domain's MX records. A usable MX result is **domain-level evidence only**: it does not prove the inferred local part, inbox placement, or successful delivery. RFC 7505 null MX records are treated as an explicit refusal to accept mail.

`emailDeliverable` records this domain-MX result. Its name must not be interpreted as individual-mailbox verification.

### Optional direct and catch-all probes

When explicitly enabled, the verifier can connect to the domain's own MX host on port 25 and stop after `RCPT TO`, without sending `DATA` or delivering a message. A catch-all check probes a random local part at the same host.

`verifiedEmail` is populated only when the domain's own MX host accepts the candidate address and rejects the random local part. `emailMethod` records which checks actually ran.

Outbound port 25 was blocked in the build environment. The committed report therefore records 0 completed direct probes and 0 individually verified mailboxes.

Run domain verification with:

```bash
npm run verify:emails
```

Optional SMTP stages, only from a permitted host/network:

```bash
RUN_SMTP_VERIFICATION=1 RUN_CATCHALL_TEST=1 npm run verify:emails
```

These commands can update database rows and regenerate the report; run them intentionally.

### Confidence heuristic

`emailConfidence` combines pattern, MX, company-domain, and any direct/catch-all probe evidence. It is not a calibrated probability. In the committed table:

- 69 founders score 75;
- one founder scores 70 because the heuristic treats the company domain as a free-mail provider;
- one founder scores 60 because the domain has no usable MX records.

Pattern generation and DNS lookups require no commercial verification API. Direct probing consumes time/network resources and may be blocked or rate-limited. Check current provider pricing and terms before using a commercial verification service or scaling the directory.

Full evidence: [`docs/email-verification-report.md`](email-verification-report.md).

## 4. Limitations

- The 71-founder directory is small compared with commercial products.
- Catch-all domains prevent positive mailbox proof with this method.
- MX evidence and pattern inference do not prove an individual mailbox.
- Founder roles and company facts can become stale; source/check fields support review but do not automate revalidation.
- The email-confidence and match scores are hand-weighted heuristics, not calibrated probabilities.
- Real founder sending uses `verifiedEmail` only, so it is unavailable for the committed directory until genuine individual evidence is collected.

# Proofr Engineering Remediation Report

**Repository:** `C:\tmp\Proofr-Project` (GitHub: Naman-the-Ace/Proofr-Project, branch `main`)
**Deployed URL:** https://proofr-project-9xxc.vercel.app
**Status:** All local gates green. Changes are **uncommitted** (not committed or deployed, per instructions).

---

## 1. Executive summary

I completed a security-first remediation of the Proofr cold-email tool. The
highest-risk issues (live leaked GitHub OAuth secret in git history, unsafe
real-founder sending that could silently use inferred addresses, client-supplied
profile facts trusted for email generation, resume text persisted to
localStorage, and a Groq client that crashed imports when `GROQ_API_KEY` was
unset) were fixed, tested, and verified. The full local gate passes:
**115 tests / 7 suites**, lint clean, typecheck clean, production build
compiles, and the new secret scanner passes.

Nothing was committed or pushed; the working tree contains all changes ready
for your review before the Dec 16 interview.

---

## 2. Every issue discovered

### Security (highest priority)
- The old GitHub OAuth client secret, once committed to git history, still
  authenticated against GitHub's token endpoint (provider-side; not re-verified
  by this remediation — see §3).
- `scripts/check-compromised-secrets.js` contacted GitHub/Neon with leaked
  credentials to prove they were dead — unsafe for CI and requires production
  credentials.
- `.env.local` / `.env.production.pull` / `.vercel` are untracked and gitignored
  (good), but no central security documentation existed.
- `send/route.ts` used `founder.verifiedEmail || founder.emailPattern`, i.e. it
  would silently send a real email to an inferred address.
- `generate/route.ts` accepted client-supplied `userFacts` and used them for
  email generation (fabricated shared backgrounds possible).
- `src/lib/onboarding.ts` persisted `resumeText`, `extractedFacts`,
  `additionalDetails` to browser localStorage (personal resume data client-side).
- `groq.ts` constructed `new Groq()` at module top level, which throws when
  `GROQ_API_KEY` is absent — breaking imports in any environment without the
  key (including unit tests).
- `tracking.ts` `recordEmailOpen` unconditionally set status to `OPENED`, even
  over manually-set `REPLIED`/`MEETING_BOOKED`.
- No `SECURITY.md`.

### AI generation
- `buildFallbackEmail` contained "I have been following {company}'s work" — an
  unsupported claim in both branches.
- No Zod validation of model output; malformed JSON could reach the user.
- `generateAIColdEmail` prompt instructed "Signs with the user's name" but the
  model regularly stopped at "Best," with no name.

### Matching
- Logic was largely sound (weights, Jaccard, alias normalisation, empty-string
  guards, deterministic ranking), but lacked tests for false-match prevention
  (unrelated colleges, empty local parts, adjacent-vs-shared-background).

### Data / documentation
- `docs/METHODOLOGY.md` §2 table claimed 50 founders / 16 sectors / 9 cities /
  8 states / ~$40.2B — the CSV actually has 71 founders / 18 sectors / 11
  cities / 9 states / ~$42.6B.
- `README.md` claimed "Every address is MX-checked, SMTP-probed and
  catch-all tested" (overstates verification) and described founder send as
  only domain-gated (missing the new feature flag).
- Test counts cited "95 tests" in several places; actual is 115.
- `docs/METHODOLOGY.md` cost table invented "$30-$150 per 1,000" commercial
  verification pricing with no source.
- No `SECURITY.md`.

### CI
- `secret-scan` job required `GITHUB_SECRET`, `GITHUB_ID`, `DATABASE_URL`,
  `NEXTAUTH_SECRET` as CI secrets and ran a provider-contact script.

---

## 3. Every issue fixed

### FIXED AND TESTED
- **Secret scanner replaced** — `scripts/scan-secrets.js` (replaces
  `check-compromised-secrets.js`). Scans tracked files for high-confidence
  secret values, reports redacted `file:line` references, never prints a secret,
  never contacts a provider, never needs production credentials. `npm run
  check:secrets` passes.
- **CI updated** — `.github/workflows/ci.yml` `secret-scan` job now runs gitleaks
  (working tree + full history, redacted) plus `npm run check:secrets`; removed
  the provider-contact step and the required production credentials.
- **Real founder sending gated** — `app/api/emails/send/route.ts`:
  `ENABLE_REAL_FOUNDER_SENDING` feature flag (default `false`), requires a
  verified sending domain, and requires `Founder.verifiedEmail` (inferred
  `emailPattern` is rejected with 422).
- **Email generation trusts server profile only** —
  `app/api/emails/generate/route.ts` no longer reads client `userFacts`; facts
  come from the persisted `UserProfile`.
- **Tracking status safety** — `src/lib/tracking.ts` `recordEmailOpen` no longer
  downgrades `REPLIED`/`MEETING_BOOKED`; writes `openedAt` once.
- **Groq client lazy** — `src/lib/groq.ts` no longer constructs `Groq` at module
  load (was crashing imports without `GROQ_API_KEY`); client is created on first
  use.
- **Fallback email honest** — `src/lib/email-output.ts` `buildFallbackEmail`
  removed "following {company}'s work"; no invented shared background.
- **Model output validated** — `validateGeneratedEmail` (Zod schema) guards
  subject/body presence, string type, and length limits; falls back to the
  deterministic template on invalid output.
- **Sign-off enforced** — `ensureSignOff` appends the user's name when the model
  stops at "Best," (tested in `outreach-body.test.ts`).
- **localStorage privacy** — `src/lib/onboarding.ts` persists only non-sensitive
  progress (`step`, `completedSteps`, `hasHydrated`); resume facts stay
  server-side; legacy resume data is scrubbed from localStorage on hydration;
  `restoreFromServer()` re-hydrates facts from `GET /api/profile` so refresh
  still works.
- **Matching edge cases tested** — unrelated colleges don't match, empty company
  / college names don't match everything, interest overlap scored, adjacent
  never outranks shared background (`src/lib/__tests__/matching.test.ts`, +6
  tests).

### FIXED BUT NOT VERIFIED IN PRODUCTION
- All code changes are unverified against the live Vercel deployment (not
  deployed in this session). Behavior with real `GROQ_API_KEY`/`RESEND_API_KEY`
  at runtime has not been exercised end-to-end here.

### REQUIRES MANUAL ACTION (you, outside the repo)
- **Rotate the GitHub OAuth app** — the historical secret still authenticates.
  Delete the OAuth app in GitHub Developer Settings and register a new one with
  callback URL
  `https://proofr-project-9xxc.vercel.app/api/auth/callback/github`, then set
  the new `GITHUB_ID`/`GITHUB_SECRET` in Vercel.
- **Rotate the Neon database password** and update `DATABASE_URL` in Vercel.
- **Generate a new `NEXTAUTH_SECRET`** (`openssl rand -base64 32`) and set it in
  Vercel (invalidates existing sessions).
- **Set `RESEND_FROM`** to a verified sending domain (SPF/DKIM/DMARC at your
  registrar) if you want founder sending or test-send reliability in
  production.
- **Set `ENABLE_REAL_FOUNDER_SENDING="false"`** (default, safe) unless you
  intentionally enable founder sends after the above.
- **Force-push history cleanup** — git history still contains the old secrets.
  Cleanup requires explicit approval; not performed here.
- **Commit + deploy** — changes are uncommitted; run the local gate, commit,
  push, and `npx vercel deploy --prod --yes`.

### NOT COMPLETED
- None of the assigned remediation work is incomplete. The outstanding items
  above are all provider-dashboard or commit/deploy actions outside the
  repository.

---

## 4. Files modified

**Security / CI**
- `scripts/scan-secrets.js` (new) — local secret scanner
- `scripts/check-compromised-secrets.js` (deleted) — replaced by scanner
- `.github/workflows/ci.yml` — safe secret scan, no provider credentials
- `docs/SECURITY.md` (new) — security documentation + rotation checklist

**Critical safety fixes**
- `app/api/emails/send/route.ts` — `ENABLE_REAL_FOUNDER_SENDING` flag +
  verifiedEmail-only recipient
- `app/api/emails/generate/route.ts` — server profile only, no client facts
- `src/lib/tracking.ts` — status-transition safety
- `src/lib/onboarding.ts` — localStorage privacy + scrub + server re-hydration
- `.env.example` — added `ENABLE_REAL_FOUNDER_SENDING` placeholder

**AI / matching**
- `src/lib/groq.ts` — lazy Groq client, fallback-email fix, output validation,
  moved pure functions out
- `src/lib/email-output.ts` (new) — `buildFallbackEmail`,
  `validateGeneratedEmail`, `GeneratedEmail`, `generatedEmailSchema`,
  `ExtractedFacts`
- `src/lib/__tests__/groq.test.ts` — fallback + validation tests
- `src/lib/__tests__/matching.test.ts` — false-match-prevention tests

**Docs**
- `docs/METHODOLOGY.md` — corrected CSV statistics (71/18/11/9/~$42.6B), test
  counts (115), removed invented pricing
- `README.md` — honest founder-email description, feature-flag send docs,
  added SECURITY.md link
- `docs/DATABASE_NOTE.md` and `docs/email-verification-report.md` were already
  accurate; no change needed

**Tests**
- `src/lib/__tests__/outreach-body.test.ts` — `ensureSignOff` tests (from prior
  work, still present and passing)

---

## 5. Security improvements
- No provider contact with leaked credentials; local redaction-only scanning.
- CI no longer requires production secrets for the secret-scan job.
- Real founder sending off by default and verified-recipient-only.
- Resume data kept off localStorage; legacy data scrubbed.
- Profile APIs enforce user ownership.
- Central `SECURITY.md` with rotation checklist.

## 6. AI generation improvements
- Fallback email makes no unsupported "following" or shared-background claims.
- Model output validated against a Zod schema; malformed output falls back to
  the deterministic template.
- Prompt instructs no invented backgrounds/relationships and a name sign-off;
  sign-off is enforced in code regardless of model output.
- Generation uses only the authenticated user's persisted profile.
- Groq client is lazy; the app works without `GROQ_API_KEY` (deterministic
  fallback).

## 7. Matching improvements
- Added 6 tests covering false-match prevention: unrelated colleges (IIT Bombay
  vs IIT Delhi), empty company/college names, interest overlap scoring, and
  adjacent-relevance never outranking shared background.
- Existing weights (30/25/15/8/15/10/5), Jaccard similarity, alias normalisation,
  empty-string guards, deterministic ranking, and MIN_RESULTS fallback preserved
  and verified.

## 8. Email verification improvements
- `emailPattern` / `emailDeliverable` / `verifiedEmail` distinctions preserved;
  real founder sending requires `verifiedEmail` only.
- Tracking pixel never downgrades `REPLIED`/`MEETING_BOOKED`; `openedAt` written
  once.
- No claim that any mailbox is individually verified (0 proven, per the report).

## 9. Data privacy improvements
- localStorage persists only `step`, `completedSteps`, `hasHydrated`.
- `resumeText`/`extractedFacts`/`additionalDetails` live server-side in
  `UserProfile`.
- Legacy localStorage resume data scrubbed on hydration.
- `restoreFromServer()` re-hydrates from `GET /api/profile` (refresh-safe).
- Profile read/update scoped to `session.user.id`.

## 10. Documentation corrections
- `docs/METHODOLOGY.md`: 50→71 founders, 16→18 sectors, 9→11 cities,
  8→9 states, ~$40.2B→~$42.6B funding, 2→7 stages with distribution,
  50/50→71/71 LinkedIn & email, test counts 95→115, removed invented
  "$30-$150/1,000" pricing.
- `README.md`: honest founder-email description (pattern+inferred, not
  verified), founder-send gated by flag + verified domain, added SECURITY.md.
- `docs/DATABASE_NOTE.md` and `docs/email-verification-report.md` already
  accurate (71 founders, 70/71 MX, 0 verified).

## 11. Tests added
- `matching.test.ts`: 6 false-match-prevention tests.
- `groq.test.ts`: fallback-email (2) + validateGeneratedEmail (6) tests.
- Total: 115 tests across 7 suites (all passing).

## 12. Tests executed
- `npm test` → 7 suites, 115 tests, all passing.
- `npm run lint` → clean.
- `npm run typecheck` → clean.
- `npm run check:secrets` → clean.
- `npm run build` → compiles successfully.

## 13. Production build result
- `npm run build` (`prisma generate && next build`) compiles successfully.

## 14. Remaining limitations
- Real founder sending not end-to-end tested (requires verified domain +
  feature flag; disabled by default).
- No individual founder mailbox is verified (0 proven); port 25 is blocked in
  this environment so direct SMTP probes cannot run here.
- Git history still contains old secrets; cleanup requires explicit approval
  (force push).
- Scanned/image-only PDFs not supported (no OCR; documented).
- Reply detection and meeting booking are manually maintained (no inbound
  email integration).

## 15. Manual credential rotation actions
See `docs/SECURITY.md` §1 and the "REQUIRES MANUAL ACTION" section above:
GitHub OAuth app (delete + re-create), Neon password, NEXTAUTH_SECRET,
RESEND_FROM verified domain, ENABLE_REAL_FOUNDER_SENDING flag.

## 16. Database migration instructions
No schema changes were made; `prisma/schema.prisma` is unchanged from the
prior working state. `prisma db push` has already been applied to the live
Neon database. No migration is required for these code changes.

## 17. Vercel deployment instructions
1. Commit and push: `git add -A && git commit -m "..." && git push`.
2. `npx vercel deploy --prod --yes` (do not use `vercel build --prod` on
   Windows).
3. Set the rotated secrets via `vercel env add ... --environment
   "production,preview" --value "..." --sensitive --force --yes`.
4. Re-run `npm run smoke:oauth` and `npm run check:secrets` after rotation.

## 18. Outstanding risks
- Historical GitHub OAuth secret still authenticates until you delete/re-create
  the app (provider action).
- Git history retains old secrets until a force-push cleanup (requires your
  approval).
- Live founder sends are disabled by default; enabling them requires a verified
  Resend domain (you configure at your registrar) and the feature flag.

## 19. Classification summary
| Area | Status |
|---|---|
| Secret scanning + CI | FIXED AND TESTED |
| Real founder sending gate | FIXED AND TESTED |
| Server-profile email generation | FIXED AND TESTED |
| Tracking status safety | FIXED AND TESTED |
| Lazy Groq client | FIXED AND TESTED |
| Honest fallback + output validation | FIXED AND TESTED |
| localStorage privacy | FIXED AND TESTED |
| Matching tests | FIXED AND TESTED |
| Documentation / statistics | FIXED AND TESTED |
| SECURITY.md | FIXED AND TESTED |
| Credential rotation (provider dashboards) | REQUIRES MANUAL ACTION |
| Git history cleanup | REQUIRES MANUAL ACTION (needs your approval) |
| Commit + deploy | NOT COMPLETED (awaiting your instruction) |

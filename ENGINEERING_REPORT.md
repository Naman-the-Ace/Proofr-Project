# Proofr Engineering Remediation Report

- **Date:** December 16, 2026
- **Repository:** `C:\tmp\Proofr-Project` (`Naman-the-Ace/Proofr-Project`, branch `main`)
- **Base commit:** `4ba2123`
- **Working state:** remediations are uncommitted; no commit, push, deployment, history rewrite, or provider credential change was performed.

## 1. Executive summary

This pass addressed the failed Vercel deployment diagnosis, the Gitleaks workflow warning, AI-generation grounding, matching correctness/documentation, email/demo safety, and stale documentation.

Local verification is green:

- **124 tests across 7 suites** pass.
- ESLint reports no warnings or errors.
- TypeScript typechecking passes.
- The production Next.js build compiles and generates all routes.
- The tracked-file secret scanner passes without contacting providers.
- The CI YAML parses successfully and contains no unsupported Gitleaks `args` input.
- `git diff --check` reports no whitespace errors (only Git's LF-to-CRLF notices on Windows).

The production deployment still **requires manual GitHub Actions secret configuration**. No live deployment, OAuth, SMTP, Resend, Groq, or browser smoke run was performed in this pass.

## 2. Vercel deployment diagnosis

### Evidence inspected

- Recent `deploy.yml` runs were failing.
- Latest inspected `main` push deployment run: **49575248406**.
- Its build reached `amondnet/vercel-action@v25`; the actionable failure was:

```text
Error: Input required and not supplied: vercel-token
```

- `gh secret list` returned no repository secrets.
- The corresponding main CI run **49575248365** had passed, including its build job. The deployment failure was therefore not diagnosed as a Next.js compilation failure.

### Root cause and required action

The deploy workflow references the correct inputs, but the repository has no values for them. Add these repository Actions secrets under **GitHub → Settings → Secrets and variables → Actions**:

1. `VERCEL_TOKEN`
2. `VERCEL_ORG_ID`
3. `VERCEL_PROJECT_ID`

These values were not available and were not invented or hardcoded. Deployment remains **REQUIRES MANUAL ACTION** until they are configured and a new deployment run succeeds.

## 3. Gitleaks warning remediation

### Confirmed cause

The successful CI run still emitted:

```text
Unexpected input(s) 'args', valid inputs are ['']
```

Official `gitleaks/gitleaks-action@v2` metadata declares no `args` input. Its source invokes Gitleaks with `--redact` and scans the pushed/PR commit range. The second workflow step's custom `args` were ignored, making it a duplicate of the first scan rather than the “full history” scan its label claimed.

### Fix

Updated `.github/workflows/ci.yml` to:

- retain one supported `gitleaks/gitleaks-action@v2` scan;
- retain `fetch-depth: 0`, `GITHUB_TOKEN`, and disabled SARIF artifact upload;
- document the action's redacted pushed/PR-range behavior;
- remove the duplicate step and unsupported `args` block;
- retain `npm run check:secrets` as an independent tracked-file scan.

This removes the warning in configuration without disabling secret scanning or redaction. A post-change GitHub CI run is still required to verify the remote run itself.

Related documentation and scanner output now describe pushed/PR-range scanning accurately instead of claiming full-history coverage.

## 4. AI email-generation grounding

### Changes

- `app/api/emails/generate/route.ts` now accepts only `founderId`; the browser no longer fetches and submits profile facts for generation.
- Candidate facts continue to come only from the authenticated user's persisted `UserProfile`.
- Match evidence is recomputed from the current profile before every generation, preventing a stale `Match` row from introducing an outdated relationship.
- Stored company description, sub-sector, and location are supplied to the writer. Demo draft generation uses the same inputs.
- Shared-background evidence and situational/company context are separated in the prompt.
- Prompt rules prohibit unsupported relationships, experiences, products, achievements, metrics, and company details.
- `src/lib/email-output.ts` adds deterministic grounding checks:
  - reject relationship phrases when no shared evidence exists;
  - require supplied shared evidence in the opening of a shared-background draft;
  - retain Zod subject/body validation.
- Provider errors, malformed output, and grounding failures now use the deterministic fallback instead of failing the request or accepting the output.
- Relationship-specific templates require the corresponding computed evidence and no longer use placeholders such as `our university`.
- Template wording that implied unsupported following, prior working relationships, or current-sector employment was rewritten.
- The API's `aiGenerated` value now reflects whether validated AI output was actually used, rather than merely whether an API key exists.

### Verification

Groq tests cover unsupported relationship rejection, required shared evidence, honest fallback reporting, and refusal to render an alumni template without alumni evidence.

These are safeguards, not a semantic proof of every generated sentence. Human review remains required.

## 5. Matching implementation and documentation

### Implementation corrections

- Distinct NIT campuses are no longer collapsed into one normalized token, preventing false shared-college evidence such as NIT Trichy versus NIT Surathkal.
- Displayed match scores are capped at 1.0 after base and adjacent contributions.
- Regression tests now verify unrelated NIT campuses do not match and a maximum match remains capped.

### Documentation reconciliation

README and methodology now describe the actual algorithm:

- base weights 0.30/0.25/0.15-or-0.08/0.15/0.10/0.05;
- Jaccard scaling for skills and interests;
- Tier 1 shared background versus Tier 2 adjacent/company relevance;
- half-weight adjacent contributions and the 0.01 company-level floor;
- top-up behavior to 10 results when shared matches are insufficient;
- sequential ranking, deterministic tie-breaking, full-catalogue recomputation, persistence, filtering, and pagination order;
- scores as uncalibrated heuristics, not probabilities.

## 6. Email-sending and demo safety

### Founder sending

Centralized readiness checks in `src/lib/email.ts` now require:

- `ENABLE_REAL_FOUNDER_SENDING="true"`;
- Resend as the transport;
- a custom, non-sandbox `RESEND_FROM` sender (domain verification remains a Resend dashboard requirement);
- the existing per-recipient `Founder.verifiedEmail` check in the send route.

Additional safeguards:

- Demo/`@proofr.local` accounts cannot send to founders.
- The outreach list uses the same opt-in/transport readiness logic as the send endpoint.
- The UI shows the founder-send action only for a recipient with `verifiedEmail`.
- SMTP and Resend sandbox are explicitly excluded from founder sending.
- Existing records are reset to `DRAFT`/`sentAt: null` before a new provider attempt, preventing edited but unsent content from retaining an old `SENT` state.

### Test sending

- Resend sandbox behavior remains restricted to the configured test inbox.
- Demo accounts now use `TEST_RECIPIENT_EMAIL` regardless of transport because `@proofr.local` is non-deliverable.
- A demo test send without a real configured recipient returns `503 TEST_RECIPIENT_NOT_CONFIGURED` before creating/sending a record.

### Demo consistency

- Login copy now describes separate temporary accounts rather than a shared demo identity.
- `.env.example` documents per-visitor accounts and the demo test-recipient requirement.
- README/methodology/security docs match the implemented 24-hour opportunistic cleanup and independent per-visitor drafts/matches.

Email helper tests cover sandbox/custom-domain/SMTP recipient behavior, demo override behavior, explicit opt-in, and transport readiness. No real email was sent during verification.

## 7. Documentation corrections

- Rewrote `README.md` around current setup, architecture, matching, grounding, sending, demo, validation, deployment, and limitations.
- Rewrote `docs/METHODOLOGY.md` while preserving the nine required sections and removing stale algorithm, demo, test-count, model-size, and live-pass claims.
- Reworked `docs/DATABASE_NOTE.md` to distinguish MX evidence from mailbox proof and correct the committed confidence-score distribution.
- Updated `docs/SECURITY.md` for current Gitleaks scope, Vercel secrets, demo restrictions, and test/founder sending behavior.
- Updated `docs/email-verification-report.md` and its generator so regenerated reports will not claim MX records prove deliverability.
- Updated `CHANGELOG.md` and `scripts/scan-secrets.js` wording to stop claiming full-history Gitleaks scans.
- Removed the unsupported MIT-license statement from the README because no license file is present.

## 8. Validation results

| Check | Result |
| --- | --- |
| `npm test -- --runInBand` | PASS — 7 suites, 124 tests |
| `npm run lint` | PASS — no warnings/errors |
| `npm run typecheck` | PASS |
| `npm run check:secrets` | PASS — redacted tracked-file scan, no provider contact |
| `npm run build` | PASS — Prisma 5.22 client generated; Next.js production build completed |
| CI YAML parse with `js-yaml` | PASS — 5 secret-scan steps, no `args` input |
| `git diff --check` | PASS — no whitespace errors |

Not executed:

- Live Vercel deployment or post-change GitHub Actions runs.
- Live `smoke`, browser, UX, OAuth, onboarding, fresh-user, or demo-isolation suites.
- Real Groq generation, OAuth exchange, SMTP/Resend delivery, DNS/SMTP founder verification, or database mutation.
- `npm audit` remediation or dependency upgrades.

## 9. Files changed

### CI and operational documentation

- `.github/workflows/ci.yml`
- `CHANGELOG.md`
- `scripts/scan-secrets.js`
- `scripts/verify-emails.ts`

### AI generation and matching

- `src/lib/groq.ts`
- `src/lib/email-output.ts`
- `src/lib/templates.ts`
- `src/lib/matching.ts`
- `src/lib/demo-seed.ts`
- `src/lib/validation.ts`
- `app/api/emails/generate/route.ts`
- `app/(dashboard)/profile/[id]/page.tsx`

### Email and demo safety

- `src/lib/email.ts`
- `app/api/emails/route.ts`
- `app/api/emails/send/route.ts`
- `app/api/emails/send-test/route.ts`
- `app/(dashboard)/outreach/page.tsx`
- `app/(auth)/login/login-form.tsx`
- `.env.example`

### Tests

- `src/lib/__tests__/groq.test.ts`
- `src/lib/__tests__/email.test.ts`
- `src/lib/__tests__/matching.test.ts`

### Documentation

- `README.md`
- `docs/METHODOLOGY.md`
- `docs/DATABASE_NOTE.md`
- `docs/SECURITY.md`
- `docs/email-verification-report.md`
- `ENGINEERING_REPORT.md`

No Prisma schema or dependency manifest changes were made, so no database migration is required for this pass.

## 10. Remaining actions and risks

### REQUIRES MANUAL ACTION

1. Add `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` to GitHub repository Actions secrets, then run the deployment workflow and inspect its result.
2. Commit and push these changes only after review; no Git mutation was performed here.
3. After deployment, run the appropriate live OAuth/API/browser/demo smoke checks with deliberate provider/database access.
4. Configure production application environment variables and the exact GitHub OAuth callback in their respective dashboards if not already correct.

### Remaining limitations

- The committed founder report has 0 individually verified mailboxes, so real founder sending remains unavailable for those rows.
- No live provider behavior was verified in this pass.
- Historical secret rotation/history-remediation requirements in `docs/SECURITY.md` were not re-verified or performed.
- AI grounding checks reduce unsupported claims but do not replace human review or a labeled generation-quality evaluation.
- The matching score remains an uncalibrated heuristic over a small, potentially stale curated dataset.
- Bulk delivery safeguards, rate limiting, inbound reply detection, OCR, and a migration ladder remain future work.

# Security

Proofr is a cold-email tool for job seekers. It handles candidate profile
data (resumes, education, employers, interests) and founder contact
information. This document describes the security model, credential
handling, and the steps required to operate the deployment safely.

## 1. Credential rotation (provider dashboards — manual action)

Credential rotation happens in the provider dashboards, **not** in this
repository. Do not claim that any credential has been rotated unless you
have performed the step in the corresponding provider console.

| Secret | Provider | Rotation action |
|---|---|---|
| `GITHUB_ID` / `GITHUB_SECRET` | GitHub Developer Settings → OAuth Apps | Delete the existing OAuth app and register a new one. Use callback URL `https://<your-app>.vercel.app/api/auth/callback/github`. |
| `DATABASE_URL` (Neon password) | Neon console → Databases → your database | Reset the database password, then update `DATABASE_URL` in the deployment environment. |
| `NEXTAUTH_SECRET` | Local generation (`openssl rand -base64 32`) | Generate a new value and set it in the deployment environment. Invalidates all existing sessions. |
| `RESEND_API_KEY` | Resend dashboard → API keys | Create a new key, update the environment, revoke the old one. |
| `SMTP_USER` / `SMTP_PASS` | Gmail / your SMTP provider | Rotate the app password in the provider account. |
| `GROQ_API_KEY` | Groq console → API keys | Create a new key, update the environment, delete the old one. |

When rotating, add the new value as a deployment environment variable,
verify the deployment works, then remove/revoke the old value. Never ship
a secret in the repository.

## 2. Environment configuration

- `.env`, `.env.local`, `.env.*.local` and `.vercel` are gitignored and must
  never be committed. `.env.example` contains placeholders only.
- No API keys, passwords, database URLs containing credentials, OAuth client
  secrets or signing secrets exist in tracked source files.
- `NEXTAUTH_URL` must be the deployed public origin in production
  (e.g. `https://<app>.vercel.app`), not `localhost`. Auth.js builds the
  GitHub authorization request from it; a mismatch breaks OAuth.
- Real founder sending requires `RESEND_API_KEY` and a custom `RESEND_FROM`
  domain verified in Resend. The Resend sandbox (`onboarding@resend.dev`) is
  suitable only for test sends to the account owner's configured inbox.

## 3. Git history remediation

The repository's git history previously contained credential material. That
material has been scrubbed from tracked files, but **git history still
contains it**. History cleanup (filter-repo / rebase) requires explicit
approval and a force push, and is deliberately not performed here.

Instead of contacting providers with historical credentials (which transmits
secrets), the repository now runs two safe checks:

- `gitleaks` on the pushed/PR commit range (`fetch-depth: 0`), with redaction,
  in CI (`secret-scan` job). The action does not accept a custom `args` input.
- `npm run check:secrets` (`scripts/scan-secrets.js`), a local scanner that
  reports possible committed secret values as redacted `file:line`
  references. It never prints a secret value and never contacts an external
  provider.

If `npm run check:secrets` fails, remove the value from the tracked file,
replace it with a placeholder, and configure the real value only as a
deployment environment variable.

## 4. OAuth security

- GitHub OAuth is server-side via NextAuth v5. The browser never sees
  `GITHUB_SECRET`; it is used only on the server during the token exchange.
- The OAuth app callback URL must exactly match
  `<NEXTAUTH_URL>/api/auth/callback/github`. Register it in GitHub Developer
  Settings → OAuth Apps → your app.
- Demo access is opt-in (`DEMO_MODE=true`) and creates a per-visitor throwaway
  account. Demo accounts are swept after 24 hours. Demo credentials are never
  committed.

## 5. Database credential security

- `DATABASE_URL` is a deployment secret. Neon credentials must not appear in
  the repository or in documentation.
- The `Founder.verifiedEmail` field is populated **only** when the domain's
  own MX host accepted the address and rejected a random local part. An MX
  record or a pattern-inferred address is never treated as a verified
  mailbox.
- `fundingTotalUsd` uses Prisma `BigInt`; API routes serialize it safely.

## 6. API key management

- `GROQ_API_KEY` powers AI email generation. When absent, the tool falls back
  to a deterministic template, so the product stays usable without an LLM key.
- `RESEND_API_KEY` powers production sending. The free tier sends from the
  Resend sandbox domain and can only reach the account owner; a verified
  domain is required to send to founders.
- `SMTP_PASS` (Gmail app password) is used only for local-development SMTP
  sending; Gmail rejects app-password SMTP from Vercel datacenter IPs.

## 7. Upload security

- Resume uploads are PDF-only: the upload route rejects anything that does not
  start with `%PDF-`, enforces a 3.5 MB size cap, and returns `422` for
  corrupted, password-protected, or image-only (no extractable text) PDFs.
- Scanned/image-only PDFs are a known limitation — OCR is not implemented.
- Extracted resume facts are stored server-side in `UserProfile`, not in
  browser localStorage. localStorage keeps only non-sensitive onboarding
  progress (step, completed steps). Legacy resume data previously written to
  localStorage is scrubbed on hydration.

## 8. User data privacy

- Candidate resumes and extracted facts are personal information. They are
  stored server-side and scoped to the authenticated user.
- Profile APIs enforce ownership: a request can only read or update the
  caller's own `UserProfile` (`userId === session.user.id`).
- Founder contact addresses are pattern-inferred (`firstname@domain`) and
  domain MX-checked. They are not read from published contact pages. Nothing
  is sent to a founder unless real founder sending is explicitly enabled and
  the address is individually verified.
- Email generation does not trust client-supplied profile facts; it uses the
  authenticated user's persisted profile only.

## 9. Email sending safety

- Real founder sending is disabled by default (`ENABLE_REAL_FOUNDER_SENDING`
  must be `true`).
- Even when enabled, a founder send requires an individually verified
  recipient (`Founder.verifiedEmail`). Inferred `emailPattern` addresses are
  never used for real sending.
- Test sends never go to a founder. They normally target the authenticated
  user's inbox; Resend sandbox and non-deliverable demo accounts use the
  operator-controlled `TEST_RECIPIENT_EMAIL`. A demo send without that
  configuration is rejected with `503`.
- Demo accounts cannot use real founder sending, even when the global flag is
  enabled. Founder sending also requires Resend with a custom sender, not SMTP.
- Both send routes reset edited records to `DRAFT` before contacting the
  provider and move them to `SENT` only after provider acceptance; failures
  leave the attempted content as `DRAFT`.
- The founder email body contains exactly what the candidate wrote: no
  product footer, no tracking pixel, and no match reasons (match reasons
  describe the candidate's own profile).

## 10. Outreach tracking

- The open-tracking pixel (`/api/track/open/[id]`) records an `OPENED`
  status. An open is not proof a human read the email — image blocking and
  privacy proxies affect it. A pixel hit never downgrades a manually-set
  `REPLIED` or `MEETING_BOOKED` status, and `openedAt` is written once.
- Reply detection and meeting booking are **manually maintained** by the
  candidate (status dropdown on the Outreach board). There is no inbound
  email integration.

## 11. Deployment security

- The production build runs `prisma generate && next build`. Prisma client
  generation is part of the build so the deployed schema matches the code.
- CI runs on pushes and pull requests to `main`: secret scan, lint, typecheck,
  tests, and production build. No production credentials are required for the
  unit-test job.
- The separate Vercel deploy workflow requires `VERCEL_TOKEN`,
  `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` repository Actions secrets.
- Deploy with `npx vercel deploy --prod --yes`. Do not use `vercel build
  --prod` on Windows.

## 12. Checklist for the operator

- [ ] Rotate `GITHUB_SECRET` in GitHub Developer Settings (delete + re-create
      the OAuth app; update the callback URL).
- [ ] Rotate the Neon database password and update `DATABASE_URL`.
- [ ] Generate a new `NEXTAUTH_SECRET`.
- [ ] Set `RESEND_FROM` to a verified domain (SPF/DKIM/DMARC published).
- [ ] Add `ENABLE_REAL_FOUNDER_SENDING="false"` (default) unless you
      intentionally want founder sends.
- [ ] Confirm no secret values exist in tracked files (`npm run check:secrets`
      passes).
- [ ] Confirm `.env*`, `.vercel` are gitignored and untracked.
- [ ] Run the full local gate before deploying:
      `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.

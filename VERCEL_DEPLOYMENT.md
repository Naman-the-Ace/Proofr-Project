# Vercel Deployment Guide

## Quick Deploy (5 minutes)

### Option 1: Vercel Dashboard (Recommended)

1. **Go to Vercel**: https://vercel.com/new
2. **Import Git Repository**: Select `Naman-the-Ace/Proofr-Project`
3. **Configure Project**:
   - Framework Preset: **Next.js** (auto-detected)
   - Root Directory: `./` (default)
   - Build Command: `prisma generate && next build` (auto-detected from package.json)
   - Output Directory: `.next` (default)
4. **Add Environment Variables** (click "Environment Variables" section):

```
DATABASE_URL=postgresql://USER:PASSWORD@HOST/neondb?sslmode=require
NEXTAUTH_SECRET=YOUR_RANDOM_32_CHAR_SECRET
NEXTAUTH_URL=https://your-app.vercel.app
GITHUB_ID=YOUR_GITHUB_OAUTH_CLIENT_ID
GITHUB_SECRET=YOUR_GITHUB_OAUTH_CLIENT_SECRET
GROQ_API_KEY=YOUR_GROQ_API_KEY_HERE
GROQ_MODEL=qwen/qwen3.8-27b
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=YOUR_GMAIL_APP_PASSWORD_HERE
EMAIL_FROM=your-email@gmail.com
NEXT_PUBLIC_APP_URL=https://your-app.vercel.app
```

> **Never commit real values into this file.** Every variable above is a placeholder.
> Copy `.env.example` instead, fill it in locally, and keep it out of git — `.env*` is
> already gitignored and a secret scan runs on every push.
>
> **Note**: Replace `YOUR_GROQ_API_KEY_HERE` with your actual Groq API key from https://console.groq.com
> Replace `YOUR_GMAIL_APP_PASSWORD_HERE` with your Gmail App Password (not regular password)

5. **Deploy**: Click "Deploy"

### Option 2: Vercel CLI (If you have Vercel account)

```bash
cd C:\Users\naman\Downloads\ProofR Hackathon\proofr-cold-email-tool
npm i -g vercel
vercel login
vercel --prod
```

## Post-Deploy Steps

1. **Run Database Migrations**:
   - Go to Vercel Dashboard → Your Project → Settings → Functions
   - Or run locally: `npx prisma migrate deploy`

2. **Seed Database**:
   ```bash
   npx prisma db seed
   ```

3. **Update GitHub OAuth Callback URL**:
   - Go to GitHub Settings → Developer settings → OAuth Apps
   - Update callback to: `https://your-app.vercel.app/api/auth/callback/github`

4. **Verify Deployment**:
   - Visit your deployed URL
   - Test signup with GitHub
   - Test resume upload and matching

## Environment Variables Reference

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | ✅ | Neon PostgreSQL connection string |
| `NEXTAUTH_SECRET` | ✅ | Random 32-char string (already set) |
| `NEXTAUTH_URL` | ✅ | Your Vercel deployment URL |
| `GITHUB_ID` | ✅ | GitHub OAuth App Client ID |
| `GITHUB_SECRET` | ✅ | GitHub OAuth App Client Secret |
| `GROQ_API_KEY` | ✅ | Groq API key for LLM (get from console.groq.com) |
| `GROQ_MODEL` | | Default: `qwen/qwen3.8-27b` |
| `SMTP_HOST` | ✅ | smtp.gmail.com |
| `SMTP_PORT` | | 587 |
| `SMTP_USER` | ✅ | Your Gmail address |
| `SMTP_PASS` | ✅ | Gmail App Password (not regular password) |
| `EMAIL_FROM` | ✅ | Same as SMTP_USER |
| `NEXT_PUBLIC_APP_URL` | ✅ | Your Vercel deployment URL |

## Troubleshooting

### Build Fails with Prisma
```bash
# Add to vercel.json or build command:
prisma generate && next build
```

### Database Connection Issues
- Ensure Neon DB allows connections from Vercel IPs (0.0.0.0/0)
- Check DATABASE_URL format includes `?sslmode=require`

### GitHub OAuth Fails
- Verify callback URL matches exactly: `https://your-domain.vercel.app/api/auth/callback/github`
- Check GITHUB_ID and GITHUB_SECRET are correct

### Email Not Sending
- Use Gmail App Password (not regular password)
- Enable 2FA on Gmail first
- Generate App Password: Google Account → Security → App Passwords

## Project Structure for Vercel

```
proofr-cold-email-tool/
├── .github/workflows/     # CI/CD (auto-deploy on push)
├── prisma/
│   ├── schema.prisma      # Database schema
│   └── seed.ts            # 50 startup seed data
├── src/
│   ├── app/               # Next.js 14 App Router
│   │   ├── api/           # API routes
│   │   └── (dashboard)/   # Protected routes
│   ├── components/        # React components
│   ├── lib/               # Utilities (Prisma, Groq, etc.)
│   └── hooks/             # Custom hooks
├── vercel.json            # Vercel config (optional)
├── package.json
└── README.md
```

## Deployment Checklist

- [ ] Repository imported to Vercel
- [ ] All 13 environment variables added
- [ ] Build succeeds
- [ ] Deployment succeeds
- [ ] Database migrations run
- [ ] Database seeded
- [ ] GitHub OAuth callback updated
- [ ] Test signup flow
- [ ] Test resume upload
- [ ] Test matching
- [ ] Test email generation
- [ ] Test email send to self
- [ ] Test outreach tracker

## Your Deployed URLs (After Deploy)

- **Production**: `https://proofr-project.vercel.app` (or your custom domain)
- **Preview Deployments**: Auto-created for each PR
- **Vercel Dashboard**: https://vercel.com/dashboard
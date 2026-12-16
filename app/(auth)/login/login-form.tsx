'use client'

import { Suspense, useEffect, useState } from 'react'
import { signIn } from 'next-auth/react'
import { useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Github, Mail, Lock, AlertCircle, FlaskConical, Info } from 'lucide-react'

type OAuthStatus = {
  ok: boolean
  reason: string
  callbackUrl: string
} | null

function oauthErrorMessage(code: string | null): string {
  if (!code) return ''
  if (code === 'Configuration' || code === 'CallbackRouteError' || code === 'Callback') {
    return 'GitHub sign-in could not be completed. The OAuth app registered on GitHub is pointing its callback at http://localhost:3000, so GitHub refuses to hand the session back to this deployment. See the README section "Fixing GitHub sign-in".'
  }
  if (code === 'AccessDenied') {
    return 'The GitHub authorisation was cancelled or declined.'
  }
  return 'GitHub sign-in could not be completed. Please try again, or use the demo account below.'
}

function LoginForm({ demoEnabled }: { demoEnabled: boolean }) {
  const searchParams = useSearchParams()
  const callbackUrl = searchParams.get('callbackUrl') || '/matches'
  const error = searchParams.get('error')
  const [isLoading, setIsLoading] = useState(false)
  const [isDemoLoading, setIsDemoLoading] = useState(false)
  const [demoError, setDemoError] = useState('')
  const [oauthStatus, setOauthStatus] = useState<OAuthStatus>(null)

  // Ask the server whether the OAuth app is actually wired to this
  // deployment. If it is not, say so before the visitor clicks a button that
  // would dead-end, and point them at the path that does work.
  useEffect(() => {
    let cancelled = false
    fetch('/api/auth/oauth-status')
      .then(response => (response.ok ? response.json() : null))
      .then(data => {
        if (!cancelled && data) setOauthStatus(data)
      })
      .catch(() => {
        // If the status cannot be determined, behave exactly as before.
      })
    return () => {
      cancelled = true
    }
  }, [])

  const handleGitHubSignIn = () => {
    setIsLoading(true)
    signIn('github', { callbackUrl })
  }

  const handleDemoSignIn = async () => {
    setIsDemoLoading(true)
    setDemoError('')
    try {
      const response = await fetch('/api/auth/demo', { method: 'POST' })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok || !payload.success) {
        throw new Error(payload.message || 'Demo access is not available')
      }
      // A full navigation guarantees the server sees the new session cookie.
      window.location.assign(payload.redirectTo || callbackUrl)
    } catch (err) {
      setDemoError(err instanceof Error ? err.message : 'Demo access failed')
      setIsDemoLoading(false)
    }
  }

  const message = oauthErrorMessage(error)
  const oauthMisconfigured = oauthStatus?.ok === false

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
            <Github className="h-7 w-7 text-primary" />
          </div>
          <CardTitle className="text-2xl">Welcome to Proofr</CardTitle>
          <CardDescription>
            Sign in with GitHub to start finding founders at Indian startups
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {message && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
              <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
              <span>{message}</span>
            </div>
          )}

          {oauthMisconfigured && !message && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-muted text-sm">
              <Info className="h-4 w-4 flex-shrink-0 mt-0.5 text-muted-foreground" />
              <span className="text-muted-foreground">
                GitHub sign-in is not connected to this deployment yet, so it will send you
                back here. Use the demo account below to explore the whole product now.
              </span>
            </div>
          )}

          <Button
            onClick={handleGitHubSignIn}
            disabled={isLoading}
            className="w-full gap-2"
            size="lg"
          >
            <Github className="h-5 w-5" />
            {isLoading ? 'Redirecting to GitHub...' : 'Continue with GitHub'}
          </Button>

          {demoEnabled && (
            <>
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-card px-2 text-muted-foreground">or</span>
                </div>
              </div>

              <Button
                onClick={handleDemoSignIn}
                disabled={isDemoLoading}
                variant={oauthMisconfigured ? 'default' : 'outline'}
                className="w-full gap-2"
                size="lg"
              >
                <FlaskConical className="h-5 w-5" />
                {isDemoLoading ? 'Opening the demo...' : 'Explore with a sample profile'}
              </Button>

              <p className="text-center text-xs text-muted-foreground">
                Opens your own temporary demo account with a completed profile. Your drafts
                stay separate from other reviewers and founder sending is disabled.
              </p>

              {demoError && (
                <p className="text-center text-xs text-destructive">{demoError}</p>
              )}
            </>
          )}

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">Single sign-on</span>
            </div>
          </div>

          <p className="text-center text-xs text-muted-foreground">
            We use GitHub for authentication. Your password is never shared with us, and
            you can revoke access at any time from your GitHub settings.
          </p>
        </CardContent>
        <CardFooter className="flex flex-col space-y-4">
          <p className="text-xs text-center text-muted-foreground">
            By continuing, you agree to our{' '}
            <a href="/terms" className="underline hover:text-primary">Terms of Service</a>{' '}
            and{' '}
            <a href="/privacy" className="underline hover:text-primary">Privacy Policy</a>
          </p>
          <div className="flex items-center justify-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Lock className="h-3 w-3" />
              Secure & private
            </span>
            <span className="flex items-center gap-1">
              <Mail className="h-3 w-3" />
              No spam
            </span>
          </div>
        </CardFooter>
      </Card>
    </div>
  )
}

export default function LoginFormWithSearchParams(props: { demoEnabled: boolean }) {
  return (
    <Suspense fallback={null}>
      <LoginForm {...props} />
    </Suspense>
  )
}

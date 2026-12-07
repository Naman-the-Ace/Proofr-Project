'use client'

import { Suspense, useState } from 'react'
import { signIn } from 'next-auth/react'
import { useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Github, Mail, Lock, AlertCircle, FlaskConical } from 'lucide-react'

const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === 'true'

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

function LoginForm() {
  const searchParams = useSearchParams()
  const callbackUrl = searchParams.get('callbackUrl') || '/matches'
  const error = searchParams.get('error')
  const [isLoading, setIsLoading] = useState(false)
  const [isDemoLoading, setIsDemoLoading] = useState(false)
  const [demoError, setDemoError] = useState('')

  const handleGitHubSignIn = () => {
    setIsLoading(true)
    signIn('github', { callbackUrl })
  }

  const handleDemoSignIn = async () => {
    setIsDemoLoading(true)
    setDemoError('')
    try {
      const response = await fetch('/api/auth/demo', { method: 'POST' })
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}))
        throw new Error(payload.message || 'Demo access is not available')
      }
      const payload = await response.json().catch(() => ({}))
      if (!payload.success) {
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

          <Button
            onClick={handleGitHubSignIn}
            disabled={isLoading}
            className="w-full gap-2"
            size="lg"
          >
            <Github className="h-5 w-5" />
            {isLoading ? 'Redirecting to GitHub...' : 'Continue with GitHub'}
          </Button>

          {DEMO_MODE && (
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
                variant="outline"
                className="w-full gap-2"
                size="lg"
              >
                <FlaskConical className="h-5 w-5" />
                {isDemoLoading ? 'Opening the demo...' : 'Explore with a sample profile'}
              </Button>

              <p className="text-center text-xs text-muted-foreground">
                Opens a shared demo account with a completed profile so you can look around
                immediately. Nothing you do here affects a real account.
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

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  )
}

import LoginForm from './login-form'

export const dynamic = 'force-dynamic'

export default function LoginPage() {
  // Read the flag on the server and pass it down, so the server-rendered HTML
  // and the hydrated client agree on what the visitor sees.
  const demoEnabled =
    process.env.DEMO_MODE?.trim().toLowerCase() === 'true' ||
    process.env.NEXT_PUBLIC_DEMO_MODE?.trim().toLowerCase() === 'true'

  return <LoginForm demoEnabled={demoEnabled} />
}

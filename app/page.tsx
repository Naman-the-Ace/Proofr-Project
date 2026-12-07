import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ArrowRight, Users, Mail, CheckCircle, Target, Zap } from 'lucide-react'

const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === 'true'

export default function HomePage() {
  return (
    <div className="flex flex-col">
      {/* Hero Section */}
      <section className="relative overflow-hidden py-20 md:py-32">
        <div className="container px-4 mx-auto">
          <div className="max-w-3xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-sm font-medium mb-6">
              <Zap className="h-3 w-3" />
              Built for Indian startup job seekers
            </div>
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight text-foreground mb-6">
              Cold Email Tool for <span className="text-primary">Indian Startups</span>
            </h1>
            <p className="text-lg md:text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
              Find the right founders, generate personalized cold emails based on what you have in common, and track your outreach. Like Mapped, but for India&rsquo;s startup ecosystem.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button size="lg" className="w-full sm:w-auto" asChild>
                <Link href="/login">Start Free - Sign in with GitHub</Link>
              </Button>
              {DEMO_MODE && (
                <Button size="lg" variant="outline" className="w-full sm:w-auto" asChild>
                  <Link href="/login?demo=1">Explore the demo instead</Link>
                </Button>
              )}
              <Button size="lg" variant="outline" className="w-full sm:w-auto" asChild>
                <Link href="#how-it-works">
                  See How It Works
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="how-it-works" className="py-20 bg-muted/30">
        <div className="container px-4 mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-4">How It Works</h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Four simple steps to personalized founder outreach
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <FeatureCard
              icon={Users}
              title="Add Your Background"
              description="Upload your CV and answer a few questions. We extract your education, companies, skills, interests, and activities."
              step="1"
            />
            <FeatureCard
              icon={Target}
              title="Find Right Founders"
              description="Get a ranked list of 50+ Indian startup founders matched by shared college, company, location, skills, and interests."
              step="2"
            />
            <FeatureCard
              icon={Mail}
              title="Review & Send Emails"
              description="AI generates personalized emails for each founder using your commonalities. Review, edit, and send test emails to yourself."
              step="3"
            />
            <FeatureCard
              icon={CheckCircle}
              title="Track Outreach"
              description="See who you contacted, when you sent, and track responses. Kanban board: Draft → Sent → Opened → Replied → Meeting."
              step="4"
            />
          </div>
        </div>
      </section>

      {/* Why Proofr */}
      <section className="py-20">
        <div className="container px-4 mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-4">Why Proofr?</h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Built specifically for job seekers targeting Indian startups
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <BenefitCard
              title="India-First Database"
              description="50+ hand-curated Indian startups across Fintech, Edtech, SaaS, Consumer, and more. Founders from Razorpay, Cred, Zepto, Meesho, PhysicsWallah, and more."
            />
            <BenefitCard
              title="Transparent Matching"
              description="See exactly why each founder was recommended - shared college, previous company, hometown, skills, or interests. No black box algorithms."
            />
            <BenefitCard
              title="Frugal & Open Source"
              description="Built with open-source models (Groq / Qwen3.8) and free tiers. $0 running cost. No vendor lock-in. Deploy on Vercel free tier."
            />
            <BenefitCard
              title="Personalized Emails"
              description="Each email opens with your specific commonality, references the founder's company, and has a clear low-friction ask. Not generic templates."
            />
            <BenefitCard
              title="Test Mode"
              description="Send test emails to your own inbox to review before real outreach. No accidental emails to founders during testing."
            />
            <BenefitCard
              title="Production Ready"
              description="Full authentication, database, queue, and deploy pipeline from Day 1. Built with Next.js 14, Prisma, PostgreSQL, and TypeScript."
            />
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 bg-primary text-primary-foreground">
        <div className="container px-4 mx-auto text-center">
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-4">Ready to Start Your Outreach?</h2>
          <p className="text-lg mb-8 max-w-2xl mx-auto opacity-90">
            Join early users finding their dream roles at Indian startups. Free to start, no credit card required.
          </p>
          <Button size="lg" variant="secondary" className="w-full sm:w-auto" asChild>
            <Link href="/login">Get Started Free</Link>
          </Button>
        </div>
      </section>
    </div>
  )
}

function FeatureCard({ icon: Icon, title, description, step }: { icon: React.ComponentType<{ className?: string }>; title: string; description: string; step: string }) {
  return (
    <Card className="relative overflow-hidden">
      <div className="absolute top-4 left-4 text-primary/20 text-6xl font-bold">{step}</div>
      <CardHeader>
        <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center mb-4">
          <Icon className="h-6 w-6 text-primary" />
        </div>
        <CardTitle className="text-xl">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <CardDescription className="text-base">{description}</CardDescription>
      </CardContent>
    </Card>
  )
}

function BenefitCard({ title, description }: { title: string; description: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <CardDescription className="text-base">{description}</CardDescription>
      </CardContent>
    </Card>
  )
}
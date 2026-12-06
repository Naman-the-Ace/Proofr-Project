import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { Providers } from './providers'
import { Header } from '@/components/layout/header'
import { Toaster } from '@/components/ui/toaster'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
  fallback: ['system-ui', 'sans-serif'],
})

export const metadata: Metadata = {
  title: 'Proofr - Cold Email Tool for Indian Startups',
  description: 'Find the right founders, generate personalized cold emails, and track your outreach. Built for job seekers targeting Indian startups.',
  keywords: ['cold email', 'startup jobs', 'founder outreach', 'Indian startups', 'job search'],
  authors: [{ name: 'Proofr' }],
  openGraph: {
    title: 'Proofr - Cold Email Tool for Indian Startups',
    description: 'Find the right founders, generate personalized cold emails, and track your outreach.',
    type: 'website',
    locale: 'en_IN',
    siteName: 'Proofr',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Proofr - Cold Email Tool for Indian Startups',
    description: 'Find the right founders, generate personalized cold emails, and track your outreach.',
  },
  robots: 'index, follow',
}

export const viewport: Viewport = {
  themeColor: '#1a1a2e',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={`${inter.variable} antialiased`}>
      <head>
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/favicon.svg" />
        <link rel="manifest" href="/manifest.json" />
      </head>
      <body className="min-h-screen flex flex-col">
        <Providers>
          <Header />
          <main className="flex-1">{children}</main>
          <footer className="border-t py-8">
            <div className="container flex flex-col items-center justify-between gap-4 md:flex-row">
              <p className="text-sm text-muted-foreground">© 2026 Proofr. Built for Indian startup job seekers.</p>
              <div className="flex items-center space-x-4">
                <a href="https://github.com/Naman-the-Ace/Proofr-Project" target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-primary transition-colors">GitHub</a>
                <a href="/privacy" className="text-sm text-muted-foreground hover:text-primary transition-colors">Privacy</a>
                <a href="/terms" className="text-sm text-muted-foreground hover:text-primary transition-colors">Terms</a>
              </div>
            </div>
          </footer>
          <Toaster />
        </Providers>
      </body>
    </html>
  )
}
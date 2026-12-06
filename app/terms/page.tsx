import Link from 'next/link'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export const metadata = {
  title: 'Terms of Service - Proofr',
  description: 'Terms governing your use of the Proofr cold email tool.',
}

export default function TermsPage() {
  return (
    <div className="max-w-3xl mx-auto py-12 px-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-3xl">Terms of Service</CardTitle>
          <CardDescription>Last updated: December 2026</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          <section>
            <h2 className="text-lg font-semibold text-foreground mb-2">Acceptable use</h2>
            <p>
              Proofr is built for job seekers reaching out to startup founders about roles and internships.
              You agree not to use the tool for spam, bulk unsolicited campaigns, or any activity that
              violates applicable law or the terms of the platforms involved.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-foreground mb-2">Your responsibilities</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>Review every generated email before sending it. Generated drafts are a starting point, not a finished message.</li>
              <li>Ensure the resume you upload is your own, and that the information you provide is accurate.</li>
              <li>Comply with anti-spam law and respect the recipient&rsquo;s ability to opt out.</li>
            </ul>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-foreground mb-2">No guarantee</h2>
            <p>
              Match scores are produced by a heuristic algorithm and email drafts by a language model.
              Both are suggestions, not guarantees of relevance or accuracy. You are responsible for what
              you send.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-foreground mb-2">Availability and changes</h2>
            <p>
              The service is provided as-is and may change or become unavailable. We may update these terms
              as the product evolves, and continued use after an update constitutes acceptance.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-foreground mb-2">Contact</h2>
            <p>
              Questions about these terms? Open an issue on{' '}
              <Link href="https://github.com/Naman-the-Ace/Proofr-Project" className="underline hover:text-primary">
                the project repository
              </Link>
              .
            </p>
          </section>
        </CardContent>
      </Card>
    </div>
  )
}

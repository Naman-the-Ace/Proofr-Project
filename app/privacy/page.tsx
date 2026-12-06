import Link from 'next/link'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export const metadata = {
  title: 'Privacy Policy - Proofr',
  description: 'How Proofr handles your resume, profile data, and outreach activity.',
}

export default function PrivacyPage() {
  return (
    <div className="max-w-3xl mx-auto py-12 px-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-3xl">Privacy Policy</CardTitle>
          <CardDescription>Last updated: December 2026</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          <section>
            <h2 className="text-lg font-semibold text-foreground mb-2">What we collect</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>Your GitHub profile identifier, name, email address, and avatar image, used solely for authentication.</li>
              <li>The resume you upload, and structured facts extracted from it (education, companies, skills, interests, hometown).</li>
              <li>Your match scores, generated email drafts, and outreach status history.</li>
            </ul>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-foreground mb-2">How we use it</h2>
            <p>
              Your data is used to rank Indian startup founders against your profile, draft personalized
              outreach emails, and track your outreach status. We do not sell your data and we do not
              share it with third parties beyond the AI model provider used for text generation.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-foreground mb-2">Email sending</h2>
            <p>
              Emails are sent only to the address you specify when you test an email. Every email contains
              an open-tracking pixel, which records that the email was opened so you can follow up.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-foreground mb-2">Data retention and deletion</h2>
            <p>
              Your data is retained for as long as your account is active. You can delete your profile and
              all associated records at any time, and we remove them from the database.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-semibold text-foreground mb-2">Contact</h2>
            <p>
              Questions about this policy? Open an issue on{' '}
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

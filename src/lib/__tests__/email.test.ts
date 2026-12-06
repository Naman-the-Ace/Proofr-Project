describe('resolveTestRecipient', () => {
  const original = {
    resendApiKey: process.env.RESEND_API_KEY,
    resendFrom: process.env.RESEND_FROM,
    testRecipientEmail: process.env.TEST_RECIPIENT_EMAIL,
  }

  afterEach(() => {
    process.env.RESEND_API_KEY = original.resendApiKey
    process.env.RESEND_FROM = original.resendFrom
    process.env.TEST_RECIPIENT_EMAIL = original.testRecipientEmail
    if (original.resendApiKey === undefined) delete process.env.RESEND_API_KEY
    if (original.resendFrom === undefined) delete process.env.RESEND_FROM
    if (original.testRecipientEmail === undefined) delete process.env.TEST_RECIPIENT_EMAIL
    jest.resetModules()
  })

  async function load() {
    jest.resetModules()
    return import('@/lib/email')
  }

  it('returns the session email when no override is configured', async () => {
    delete process.env.TEST_RECIPIENT_EMAIL
    const { resolveTestRecipient } = await load()

    expect(resolveTestRecipient('candidate@example.com')).toBe('candidate@example.com')
  })

  it('applies the override when sending from the Resend sandbox domain', async () => {
    process.env.RESEND_API_KEY = 're_test'
    process.env.RESEND_FROM = 'Proofr <onboarding@resend.dev>'
    process.env.TEST_RECIPIENT_EMAIL = 'owner@example.com'
    const { resolveTestRecipient } = await load()

    expect(resolveTestRecipient('candidate@example.com')).toBe('owner@example.com')
  })

  it('applies the override when no from address is set and the sandbox default is used', async () => {
    process.env.RESEND_API_KEY = 're_test'
    delete process.env.RESEND_FROM
    process.env.TEST_RECIPIENT_EMAIL = 'owner@example.com'
    const { resolveTestRecipient } = await load()

    expect(resolveTestRecipient('candidate@example.com')).toBe('owner@example.com')
  })

  it('ignores the override when a verified domain is used', async () => {
    process.env.RESEND_API_KEY = 're_test'
    process.env.RESEND_FROM = 'Proofr <hello@proofr.xyz>'
    process.env.TEST_RECIPIENT_EMAIL = 'owner@example.com'
    const { resolveTestRecipient } = await load()

    expect(resolveTestRecipient('candidate@example.com')).toBe('candidate@example.com')
  })

  it('ignores the override when the SMTP transport is in use', async () => {
    delete process.env.RESEND_API_KEY
    process.env.RESEND_FROM = 'Proofr <onboarding@resend.dev>'
    process.env.TEST_RECIPIENT_EMAIL = 'owner@example.com'
    const { resolveTestRecipient } = await load()

    expect(resolveTestRecipient('candidate@example.com')).toBe('candidate@example.com')
  })
})

export interface EmailTemplate {
  id: string
  name: string
  subject: string
  body: string
  description: string
  isDefault: boolean
  variables: string[]
}

export const DEFAULT_TEMPLATES: EmailTemplate[] = [
  {
    id: 'cold-outreach-v1',
    name: 'Cold Outreach v1 (Default)',
    description: 'Opens with commonality, shows interest, asks for 15-min call',
    isDefault: true,
    variables: ['userName', 'founderName', 'companyName', 'sector', 'commonality', 'userContext'],
    subject: '[{{commonality}}] | {{userName}} interested in {{companyName}}',
    body: `Hi {{founderName}},

I noticed we both {{commonality}}. As a {{userContext}} interested in {{sector}}, I've been following {{companyName}}'s work in {{sector.toLowerCase()}}.

Would you be open to a 15-min call to discuss your journey? I'd love to learn from your experience.

Best,
{{userName}}`,
  },
  {
    id: 'company-interest',
    name: 'Company Interest',
    description: 'Opens with why the company is interesting, claims no shared background',
    isDefault: false,
    variables: ['userName', 'founderName', 'companyName', 'sector', 'userContext'],
    subject: '{{companyName}} | {{userName}} interested in {{sector}}',
    body: `Hi {{founderName}},

I have been following {{companyName}}'s work in {{sector.toLowerCase()}}, and the problem you are solving is one I would like to learn more about.

I am a {{userContext}} working in {{sector.toLowerCase()}}, and I would love to hear how you got to this point. Would you be open to a 15-minute call?

Best,
{{userName}}`,
  },
  {
    id: 'alumni-connection',
    name: 'Alumni Connection',
    description: 'Leads with shared college/university',
    isDefault: false,
    variables: ['userName', 'founderName', 'companyName', 'college', 'userContext'],
    subject: 'Fellow {{college}} alum | {{userName}} interested in {{companyName}}',
    body: `Hi {{founderName}},

As a fellow {{college}} alum, I wanted to reach out. I'm {{userContext}} and have been impressed by what you're building at {{companyName}}.

Would love to connect for a quick 15-min chat about your experience building in the {{sector}} space.

Best,
{{userName}}`,
  },
  {
    id: 'former-colleague',
    name: 'Former Colleague',
    description: 'References shared previous company',
    isDefault: false,
    variables: ['userName', 'founderName', 'companyName', 'previousCompany', 'userContext'],
    subject: 'From {{previousCompany}} to {{companyName}} | {{userName}}',
    body: `Hi {{founderName}},

I saw you're now at {{companyName}} - congrats! I remember our time at {{previousCompany}} and wanted to reconnect.

I'm currently {{userContext}} and would value your perspective on the {{sector}} landscape.

Open to a brief call this week?

Best,
{{userName}}`,
  },
  {
    id: 'hometown-connection',
    name: 'Hometown Connection',
    description: 'Leads with shared hometown/state',
    isDefault: false,
    variables: ['userName', 'founderName', 'companyName', 'hometown', 'userContext'],
    subject: 'From {{hometown}} | {{userName}} interested in {{companyName}}',
    body: `Hi {{founderName}},

I noticed you're also from {{hometown}}! As someone from {{hometown}} now working in {{sector}}, I've been following {{companyName}}'s journey.

Would you be open to a 15-min call? I'd love to hear about your path from {{hometown}} to building {{companyName}}.

Best,
{{userName}}`,
  },
  {
    id: 'skill-based',
    name: 'Skill-Based Outreach',
    description: 'Focuses on shared technical skills',
    isDefault: false,
    variables: ['userName', 'founderName', 'companyName', 'skills', 'userContext'],
    subject: '{{skills}} enthusiast | {{userName}} interested in {{companyName}}',
    body: `Hi {{founderName}},

I see you've worked with {{skills}} at {{companyName}} - that's exactly my stack too! As a {{userContext}} passionate about {{skills}}, I've been following your work.

Would love to connect for a brief chat about how you're using {{skills}} at {{companyName}}.

Best,
{{userName}}`,
  },
]

export function renderTemplate(template: EmailTemplate, variables: Record<string, string>): { subject: string; body: string } {
  let subject = template.subject
  let body = template.body

  for (const [key, value] of Object.entries(variables)) {
    const regex = new RegExp(`{{${key}}}`, 'g')
    subject = subject.replace(regex, value)
    body = body.replace(regex, value)
  }

  body = body.replace(/{{(\w+)\.(\w+)\(\)}}/g, (_match, key: string, method: string) => {
    const value = variables[key]
    if (value === undefined) return ''
    if (method === 'toLowerCase') return value.toLowerCase()
    if (method === 'toUpperCase') return value.toUpperCase()
    return value
  })

  return { subject, body }
}

export function getTemplateById(id: string): EmailTemplate | undefined {
  return DEFAULT_TEMPLATES.find(t => t.id === id)
}

export function getDefaultTemplate(): EmailTemplate {
  return DEFAULT_TEMPLATES.find(t => t.isDefault) || DEFAULT_TEMPLATES[0]
}

export function validateTemplateVariables(template: EmailTemplate, variables: Record<string, string>): string[] {
  const missing: string[] = []
  for (const variable of template.variables) {
    if (!variables[variable]) {
      missing.push(variable)
    }
  }
  return missing
}
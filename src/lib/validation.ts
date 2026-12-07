import { z } from 'zod'

export const stringArray = z.array(z.string().trim().min(1)).max(50)

export const userFactsSchema = z.object({
  education: stringArray.optional().default([]),
  companies: stringArray.optional().default([]),
  skills: stringArray.optional().default([]),
  interests: stringArray.optional().default([]),
  hometown: z.string().trim().max(200).optional().default(''),
  activities: stringArray.optional().default([]),
})

export const generateEmailSchema = z.object({
  founderId: z.string().trim().min(1, 'founderId is required'),
  userFacts: userFactsSchema.optional(),
})

export const emailContentSchema = z.object({
  founderId: z.string().trim().min(1, 'founderId is required'),
  subject: z.string().trim().min(1, 'subject is required').max(300),
  body: z.string().trim().min(1, 'body is required').max(20000),
})

export const sendToFounderSchema = emailContentSchema.extend({
  confirm: z.literal(true, {
    errorMap: () => ({ message: 'Sending to a founder requires an explicit confirmation.' }),
  }),
})

export const onboardingSchema = z.object({
  education: stringArray.optional(),
  companies: stringArray.optional(),
  skills: stringArray.optional(),
  interests: stringArray.optional(),
  activities: stringArray.optional(),
  preferredSectors: stringArray.optional(),
  hometown: z.string().trim().max(200).optional(),
  highSchool: z.string().trim().max(200).optional(),
})

export const emailUpdateSchema = z.object({
  subject: z.string().trim().min(1).max(300).optional(),
  body: z.string().trim().min(1).max(20000).optional(),
  status: z.enum(['DRAFT', 'SENT', 'OPENED', 'REPLIED', 'MEETING_BOOKED']).optional(),
})

export function parseBody<T>(
  schema: z.ZodSchema<T>,
  payload: unknown
): { ok: true; data: T } | { ok: false; message: string } {
  const result = schema.safeParse(payload)
  if (result.success) {
    return { ok: true, data: result.data }
  }

  const first = result.error.issues[0]
  const path = first?.path.join('.') || 'body'
  return { ok: false, message: `${path}: ${first?.message || 'invalid value'}` }
}

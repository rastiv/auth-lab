// zod/mini: the same rules as zod with a much smaller bundle.
import * as z from 'zod/mini'

// Form rules with the messages shown under each field. The server checks
// again on its own (Better-Auth); these only spare a round trip and say
// what's wrong in plain words. Only a field's first message is shown.

export const email = z
  .string()
  .check(
    z.trim(),
    z.minLength(1, 'Enter your email address.'),
    z.email("That doesn't look like an email address."),
  )

export const signInSchema = z.object({
  email,
  password: z.string().check(z.minLength(1, 'Enter your password.')),
})

/** The first message for each field, e.g. { email: 'Enter your email address.' }. */
export type FieldErrors = Partial<Record<string, string>>

export function validate(schema: z.ZodMiniType, values: unknown): FieldErrors {
  const result = schema.safeParse(values)
  if (result.success) return {}
  const errors: FieldErrors = {}
  for (const issue of result.error.issues) {
    const field = String(issue.path[0])
    errors[field] ??= issue.message
  }
  return errors
}

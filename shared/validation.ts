// zod/mini: the same rules as zod with a much smaller bundle.
import * as z from 'zod/mini'
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './password-policy'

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

// No length rule here: accounts created before the 15-character minimum
// still sign in with their shorter passwords.
export const signInSchema = z.object({
  email,
  password: z.string().check(z.minLength(1, 'Enter your password.')),
})

/** A password someone is choosing now: sign-up, reset or change. */
export const newPassword = z
  .string()
  .check(
    z.minLength(1, 'Choose a password.'),
    z.minLength(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`),
    z.maxLength(PASSWORD_MAX_LENGTH, `Use at most ${PASSWORD_MAX_LENGTH} characters.`),
  )

export const signUpSchema = z.object({ email, password: newPassword })

export const forgotPasswordSchema = z.object({ email })

export const magicLinkSchema = z.object({ email })

export const resetPasswordSchema = z.object({ password: newPassword })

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

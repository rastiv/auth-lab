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

export const setPasswordSchema = z.object({ newPassword })

export const changePasswordSchema = z.object({
  currentPassword: z.string().check(z.minLength(1, 'Enter your current password.')),
  newPassword,
})

// Codes are compared after normalizeCode() (spaces out, the dash put back).
export const oneTimeCodeSchema = z.object({
  code: z
    .string()
    .check(z.minLength(1, 'Enter the 6-digit code.'), z.regex(/^\d{6}$/, 'The code is 6 digits.')),
})

export const backupCodeSchema = z.object({
  code: z
    .string()
    .check(
      z.minLength(1, 'Enter one of your backup codes.'),
      z.regex(/^[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$/, 'A backup code looks like ab3de-f9h2k.'),
    ),
})

/**
 * What people paste or type: apps show "123 456", and a backup code may lose
 * its dash. Backup codes are case-sensitive, so the case stays.
 */
export function normalizeCode(code: string) {
  const compact = code.replace(/\s+/g, '')
  return /^[A-Za-z0-9]{10}$/.test(compact) && !/^\d+$/.test(compact)
    ? `${compact.slice(0, 5)}-${compact.slice(5)}`
    : compact
}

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

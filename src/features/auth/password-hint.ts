import { PASSWORD_MIN_LENGTH } from '@shared/password-policy'

/** Counts along as a new password is typed, so the minimum is no surprise. */
export function passwordHint(length: number) {
  if (length === 0) return `At least ${PASSWORD_MIN_LENGTH} characters.`
  if (length < PASSWORD_MIN_LENGTH) return `${PASSWORD_MIN_LENGTH - length} more to go.`
  return 'Long enough.'
}

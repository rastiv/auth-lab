const LINK_ERROR_MESSAGE = 'This link is invalid, expired, or already used. Request a new one.'

const ERROR_MESSAGES: Record<string, string> = {
  INVALID_TOKEN: LINK_ERROR_MESSAGE,
  account_not_linked:
    'An account with this email already exists, but its email is not verified yet. Verify it first (or reset the password), then try again.',
  access_denied: 'Sign-in was cancelled.',
}

/**
 * Better-Auth redirects back with ?error=<code> when an email link or an OAuth
 * sign-in fails; this is what to tell the person.
 */
export function redirectErrorMessage(params: URLSearchParams): string | undefined {
  const code = params.get('error')
  return code ? errorMessageFor(code) : undefined
}

export function errorMessageFor(code: string): string {
  return ERROR_MESSAGES[code] ?? `Sign-in failed (${code}). Please try again.`
}

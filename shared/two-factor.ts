/**
 * How an account with 2FA proves the second step, as /api/two-factor-method
 * reports it. 'app': an authenticator app (TOTP). 'email': a one-time code
 * sent by email.
 */
export type TwoFactorMethod = 'app' | 'email'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { signInSchema, validate, type FieldErrors } from '@shared/validation'
import { authClient } from '@/lib/auth-client'
import { CAPTCHA_FAILED, useTurnstile } from '@/lib/use-turnstile'
import { Button, LinkButton } from '@/ui/Button'
import { useBusy } from '@/ui/useBusy'
import { faceFor } from '@/ui/face/face-links'
import { useWatchedForm } from '@/ui/face/useWatchedForm'
import { WatchingFace } from '@/ui/face/WatchingFace'
import { PasswordField, TextField } from '@/ui/TextField'
import { Toast } from '@/ui/Toast'
import styles from './AuthScreen.module.css'
import type { ScreenProps } from './screen-props'
import { SocialButtons } from './SocialButtons'

export function SignInScreen({
  error: earlierError,
  onNavigate,
  email,
  onEmailChange,
}: ScreenProps & {
  /** An error from before this screen, e.g. a cancelled Google sign-in. */
  error?: string
}) {
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  // Fields are checked from the first submit on, then on every change, so a
  // message disappears as soon as it's fixed (but none show while typing).
  const [checking, setChecking] = useState(false)
  const submitting = useBusy()
  const captcha = useTurnstile()
  const watched = useWatchedForm(email, onEmailChange)
  const { serverError } = watched

  // Once, on arrival: the face reacts to it like to any other server error.
  const earlierErrorShown = useRef(false)
  useEffect(() => {
    if (!earlierError || earlierErrorShown.current) return
    earlierErrorShown.current = true
    void serverError(earlierError)
  }, [earlierError, serverError])

  function check(form: HTMLFormElement) {
    const errors = validate(signInSchema, Object.fromEntries(new FormData(form)))
    setFieldErrors(errors)
    return errors
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setChecking(true)
    const errors = check(event.currentTarget)
    const firstInvalid = Object.keys(errors)[0]
    if (firstInvalid) {
      watched.fail()
      const field = event.currentTarget.elements.namedItem(firstInvalid)
      if (field instanceof HTMLInputElement) field.focus()
      return
    }
    const form = new FormData(event.currentTarget)
    submitting.start()
    const headers = await captcha.headers()
    if (!headers) {
      await submitting.stop()
      return watched.serverError(CAPTCHA_FAILED)
    }
    const { data, error } = await authClient.signIn.email({
      email: String(form.get('email')),
      password: String(form.get('password')),
      fetchOptions: { headers },
    })
    captcha.reset()
    await submitting.stop()
    // The password was right, but the account has 2FA: no session until a code.
    if (data && 'twoFactorRedirect' in data && data.twoFactorRedirect) {
      // Better-Auth lists "otp" for every account once email codes are
      // configured, so "totp" decides; the server won't email those accounts.
      // (The response has the list, but the client type doesn't declare it.)
      const { twoFactorMethods } = data as { twoFactorMethods?: string[] }
      if (twoFactorMethods?.includes('totp')) return onNavigate('two-factor-app')
      const { error } = await authClient.twoFactor.sendOtp()
      if (error) return serverError(error.message ?? 'Could not send the code. Try again.')
      return onNavigate('two-factor-email')
    }
    if (!error) return
    // Only a wrong password goes; after a rate limit or an unverified email
    // the password was fine. The email stays: it isn't a secret, and it's on
    // screen anyway.
    if (error.code === 'INVALID_EMAIL_OR_PASSWORD') watched.clearPassword()
    // A failed captcha is a 403 too, so match on the code.
    void serverError(
      error.code === 'EMAIL_NOT_VERIFIED'
        ? 'Your email is not verified yet. We sent you a new verification link.'
        : (error.message ?? 'Sign-in failed. Try again.'),
    )
  }

  return (
    <div className={styles.screen} {...watched.screenProps}>
      <header className={styles.header}>
        <WatchingFace {...watched.faceProps} />
        <h1 className={styles.heading}>Sign in to your account</h1>
      </header>


      <form
        {...watched.formProps}
        className={styles.form}
        onSubmit={handleSubmit}
        onChange={(event) => {
          watched.edited()
          if (checking) check(event.currentTarget)
        }}
        noValidate
      >
        <TextField
          {...watched.emailProps}
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          error={fieldErrors.email}
          required
        />
        <PasswordField
          {...watched.passwordProps}
          label="Password"
          name="password"
          autoComplete="current-password"
          placeholder="Your password"
          error={fieldErrors.password}
          labelAction={
            <LinkButton {...faceFor('empathetic')} onClick={() => onNavigate('forgot-password')}>
              Forgot password?
            </LinkButton>
          }
          required
        />
        {captcha.widget}
        {/* The toast drops down from the button, under it. */}
        <div className={styles.submit}>
          <Button type="submit" fullWidth busy={submitting.active}>
            {submitting.active ? 'Signing in…' : 'Sign in'}
          </Button>
          {watched.toast && (
            <Toast
              key={watched.toast.id}
              message={watched.toast.message}
              {...watched.toastProps}
            />
          )}
        </div>
      </form>

      <SocialButtons />

      <div className={styles.alternatives}>
        <p>
          Prefer no password?{' '}
          <LinkButton {...faceFor('surprised')} onClick={() => onNavigate('magic-link')}>
            Email me a sign-in link
          </LinkButton>
        </p>
        <p>
          Don't have an account?{' '}
          <LinkButton {...faceFor('excited')} onClick={() => onNavigate('sign-up')}>
            Create one
          </LinkButton>
        </p>
      </div>
    </div>
  )
}

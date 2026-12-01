import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { TwoFactorMethod } from '@shared/two-factor'
import { signInSchema, validate, type FieldErrors } from '@shared/validation'
import { authClient } from '@/lib/auth-client'
import { useTurnstile } from '@/lib/use-turnstile'
import { Button, LinkButton } from '@/ui/Button'
import { PasswordField, TextField } from '@/ui/TextField'
import { Toast } from '@/ui/Toast'
import styles from './AuthScreen.module.css'
import { faceFor } from './face/face-links'
import { useWatchedForm } from './face/useWatchedForm'
import { WatchingFace } from './face/WatchingFace'
import type { ScreenProps } from './screen-props'
import { SocialButtons } from './SocialButtons'
import { TwoFactorChallenge } from './TwoFactorChallenge'

export function SignInScreen({
  error: earlierError,
  notice,
  onNavigate,
  email,
  onEmailChange,
}: ScreenProps & {
  /** An error from before this screen, e.g. a cancelled Google sign-in. */
  error?: string
  /** Good news from before this screen, e.g. a password was reset. */
  notice?: ReactNode
}) {
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  // Fields are checked from the first submit on, then on every change, so a
  // message disappears as soon as it's fixed (but none show while typing).
  const [checking, setChecking] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [twoFactorMethod, setTwoFactorMethod] = useState<TwoFactorMethod>()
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
    setSubmitting(true)
    const { data, error } = await authClient.signIn.email({
      email: String(form.get('email')),
      password: String(form.get('password')),
      fetchOptions: { headers: captcha.headers },
    })
    captcha.reset()
    setSubmitting(false)
    // The password was right, but the account has 2FA: no session until a code.
    if (data && 'twoFactorRedirect' in data && data.twoFactorRedirect) {
      // Better-Auth lists "otp" for every account once email codes are
      // configured, so "totp" decides; the server won't email those accounts.
      // (The response has the list, but the client type doesn't declare it.)
      const { twoFactorMethods } = data as { twoFactorMethods?: string[] }
      if (twoFactorMethods?.includes('totp')) return setTwoFactorMethod('app')
      const { error } = await authClient.twoFactor.sendOtp()
      if (error) return serverError(error.message ?? 'Could not send the code. Try again.')
      return setTwoFactorMethod('email')
    }
    if (!error) return
    // A failed captcha is a 403 too, so match on the code.
    void serverError(
      error.code === 'EMAIL_NOT_VERIFIED'
        ? 'Your email is not verified yet. We sent you a new verification link.'
        : (error.message ?? 'Sign-in failed. Try again.'),
    )
  }

  if (twoFactorMethod) {
    return (
      <div className="legacy">
        <TwoFactorChallenge method={twoFactorMethod} />
      </div>
    )
  }

  return (
    <div className={styles.screen} {...watched.screenProps}>
      <header className={styles.header}>
        <WatchingFace {...watched.faceProps} />
        <h1 className={styles.heading}>Sign in to your account</h1>
      </header>

      {notice}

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
          <Button type="submit" fullWidth disabled={!captcha.token || submitting}>
            {!captcha.token ? 'Verifying you are human…' : submitting ? 'Signing in…' : 'Sign in'}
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

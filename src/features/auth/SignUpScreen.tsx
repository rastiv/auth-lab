import { useState, type FormEvent } from 'react'
import { PASSWORD_MIN_LENGTH } from '@shared/password-policy'
import { signUpSchema, validate, type FieldErrors } from '@shared/validation'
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

/** Counts along as the password is typed, so the minimum is no surprise. */
function passwordHint(length: number) {
  if (length === 0) return `At least ${PASSWORD_MIN_LENGTH} characters.`
  if (length < PASSWORD_MIN_LENGTH) return `${PASSWORD_MIN_LENGTH - length} more to go.`
  return 'Long enough.'
}

export function SignUpScreen({ onNavigate, email, onEmailChange }: ScreenProps) {
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  // As on sign-in: checked from the first submit on, then on every change.
  const [checking, setChecking] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [sentTo, setSentTo] = useState<string>()
  const captcha = useTurnstile()
  const watched = useWatchedForm(email, onEmailChange)

  /**
   * While typing (`live`), the password's hint counts down instead of an
   * error: the red text would only repeat it. A submit shows it again.
   */
  function check(form: HTMLFormElement, { live = false } = {}) {
    const errors = validate(signUpSchema, Object.fromEntries(new FormData(form)))
    if (live) delete errors.password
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
    const email = String(form.get('email')).trim()
    setSubmitting(true)
    const { error } = await authClient.signUp.email({
      // Not collected: nothing in auth-lab uses it, and data we don't keep
      // can't leak. Better-Auth requires the field, so it stays empty.
      name: '',
      email,
      password: String(form.get('password')),
      fetchOptions: { headers: captcha.headers },
    })
    captcha.reset()
    setSubmitting(false)
    if (error) return watched.serverError(error.message ?? 'Sign-up failed. Try again.')
    // The same answer whether or not the address already has an account
    // (Better-Auth fakes the success), so no one can probe for accounts here.
    setSentTo(email)
    watched.succeed()
  }

  function useDifferentEmail() {
    setSentTo(undefined)
    setChecking(false)
    setFieldErrors({})
    watched.retry()
  }

  return (
    <div className={styles.screen} {...watched.screenProps}>
      <header className={styles.header}>
        <WatchingFace {...watched.faceProps} />
        <h1 className={styles.heading}>{sentTo ? 'Check your inbox' : 'Create your account'}</h1>
      </header>

      {sentTo ? (
        <div className={styles.done} role="status">
          <p>
            We sent a link to <strong>{sentTo}</strong>.
            <br />
            Open it to confirm your address, and you're signed in.
          </p>
          <p className={styles.doneNote}>
            The link works for 1 hour.
            <br />
            Nothing there? Look in your spam folder.
          </p>
          <LinkButton onClick={useDifferentEmail}>Use a different email</LinkButton>
        </div>
      ) : (
        <>
          <form
            {...watched.formProps}
            className={styles.form}
            onSubmit={handleSubmit}
            onChange={(event) => {
              watched.edited()
              if (checking) check(event.currentTarget, { live: true })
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
              autoComplete="new-password"
              placeholder="Choose a password"
              error={fieldErrors.password}
              hint={passwordHint(watched.passwordLength)}
              hintOk={watched.passwordLength >= PASSWORD_MIN_LENGTH}
              required
            />
            {captcha.widget}
            {/* The toast drops down from the button, under it. */}
            <div className={styles.submit}>
              <Button type="submit" fullWidth disabled={!captcha.token || submitting}>
                {!captcha.token
                  ? 'Verifying you are human…'
                  : submitting
                    ? 'Creating your account…'
                    : 'Create account'}
              </Button>
              {watched.toast && (
                <Toast
                  key={watched.toast.id}
                  message={watched.toast.message}
                  {...watched.toastProps}
                />
              )}
            </div>
            <p className={styles.terms}>
              By creating an account, you agree to the <a href="/terms">Terms</a>
              <br />
              and the <a href="/privacy">Privacy Policy</a>.
            </p>
          </form>

          <SocialButtons />
        </>
      )}

      <div className={styles.alternatives}>
        <p>
          Already have an account?{' '}
          <LinkButton {...faceFor('smiling')} onClick={() => onNavigate('sign-in')}>
            Sign in
          </LinkButton>
        </p>
      </div>
    </div>
  )
}

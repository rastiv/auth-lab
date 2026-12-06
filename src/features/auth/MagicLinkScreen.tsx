import { useEffect, useRef, useState, type FormEvent } from 'react'
import { magicLinkSchema, validate, type FieldErrors } from '@shared/validation'
import { authClient } from '@/lib/auth-client'
import { CAPTCHA_FAILED, useTurnstile } from '@/lib/use-turnstile'
import { Button, LinkButton } from '@/ui/Button'
import { faceFor } from '@/ui/face/face-links'
import { useWatchedForm } from '@/ui/face/useWatchedForm'
import { FaceSlot } from '@/ui/face/FaceStage'
import { TextField } from '@/ui/TextField'
import { Toast } from '@/ui/Toast'
import styles from './AuthScreen.module.css'
import { errorMessageFor } from './redirect-errors'
import type { ScreenProps } from './screen-props'

export function MagicLinkScreen({
  onNavigate,
  email,
  onEmailChange,
  error: arrivalError,
}: ScreenProps & {
  /** The ?error= code a sign-in link came back with (it lands on this screen). */
  error?: string
}) {
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  // As on sign-in: checked from the first submit on, then on every change.
  const [checking, setChecking] = useState(false)
  const captcha = useTurnstile()
  const watched = useWatchedForm(email, onEmailChange)
  const submitting = watched.busy
  const { serverError } = watched

  // A failure other than a dead link (that one has its own screen, e.g. the
  // account couldn't be created): once, on arrival.
  const arrivalErrorShown = useRef(false)
  useEffect(() => {
    if (!arrivalError || arrivalError === 'INVALID_TOKEN' || arrivalErrorShown.current) return
    arrivalErrorShown.current = true
    void serverError(errorMessageFor(arrivalError))
  }, [arrivalError, serverError])

  function check(form: HTMLFormElement) {
    const errors = validate(magicLinkSchema, Object.fromEntries(new FormData(form)))
    setFieldErrors(errors)
    return errors
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setChecking(true)
    if (Object.keys(check(event.currentTarget)).length > 0) {
      watched.fail()
      const field = event.currentTarget.elements.namedItem('email')
      if (field instanceof HTMLInputElement) field.focus()
      return
    }
    const email = String(new FormData(event.currentTarget).get('email')).trim()
    submitting.start()
    const headers = await captcha.headers()
    if (!headers) {
      await submitting.stop()
      return watched.serverError(CAPTCHA_FAILED)
    }
    const { error } = await authClient.signIn.magicLink({
      email,
      callbackURL: '/',
      // A dead link comes back here instead of as an error on sign-in.
      errorCallbackURL: '/magic-link',
      fetchOptions: { headers },
    })
    captcha.reset()
    await submitting.stop()
    if (error) return serverError(error.message ?? 'Could not send the link. Try again.')
    void watched.succeed()
    onEmailChange(email)
    onNavigate('magic-link-sent')
  }

  return (
    <div className={styles.screen} {...watched.screenProps}>
      <header className={styles.header}>
        <FaceSlot {...watched.faceProps} />
        <h1 className={styles.heading}>Sign in with a link</h1>
        <p className={styles.lead}>
          Enter your email, and we'll send you a link that signs you in. No password needed.
        </p>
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
        {captcha.widget}
        {/* The toast drops down from the button, under it. */}
        <div className={styles.submit}>
          <Button type="submit" fullWidth busy={submitting.active}>
            {submitting.active ? 'Sending…' : 'Email me a sign-in link'}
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

      <div className={styles.alternatives}>
        <p>
          Prefer your password?{' '}
          <LinkButton {...faceFor('smiling')} onClick={() => onNavigate('sign-in')}>
            Back to sign in
          </LinkButton>
        </p>
      </div>
    </div>
  )
}

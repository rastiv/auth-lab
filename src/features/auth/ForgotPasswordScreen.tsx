import { useState, type FormEvent } from 'react'
import { forgotPasswordSchema, validate, type FieldErrors } from '@shared/validation'
import { authClient } from '@/lib/auth-client'
import { CAPTCHA_FAILED, useTurnstile } from '@/lib/use-turnstile'
import { Button, LinkButton } from '@/ui/Button'
import { useBusy } from '@/ui/useBusy'
import { faceFor } from '@/ui/face/face-links'
import { useWatchedForm } from '@/ui/face/useWatchedForm'
import { WatchingFace } from '@/ui/face/WatchingFace'
import { TextField } from '@/ui/TextField'
import { Toast } from '@/ui/Toast'
import styles from './AuthScreen.module.css'
import type { ScreenProps } from './screen-props'

export function ForgotPasswordScreen({ onNavigate, email, onEmailChange }: ScreenProps) {
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  // As on sign-in: checked from the first submit on, then on every change.
  const [checking, setChecking] = useState(false)
  const submitting = useBusy()
  const [sentTo, setSentTo] = useState<string>()
  const captcha = useTurnstile()
  const watched = useWatchedForm(email, onEmailChange)

  function check(form: HTMLFormElement) {
    const errors = validate(forgotPasswordSchema, Object.fromEntries(new FormData(form)))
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
    const { error } = await authClient.requestPasswordReset({
      email,
      redirectTo: '/reset-password',
      fetchOptions: { headers },
    })
    captcha.reset()
    await submitting.stop()
    if (error) return watched.serverError(error.message ?? 'Could not send the link. Try again.')
    setSentTo(email)
    void watched.succeed()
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
        <h1 className={styles.heading}>{sentTo ? 'Check your inbox' : 'Reset your password'}</h1>
        {!sentTo && (
          <p className={styles.lead}>
            Enter the email you signed up with, and we'll send you a link to choose a new
            password.
          </p>
        )}
      </header>

      {sentTo ? (
        <div className={styles.done} role="status">
          {/* The server answers the same for every address, so this can't
              say "we sent" outright: that would tell anyone who has an account. */}
          <p>
            If <strong>{sentTo}</strong> has an account,
            <br />
            we sent it a link to choose a new password.
          </p>
          <p className={styles.doneNote}>
            The link works once, for 1 hour.
            <br />
            Nothing there? Look in your spam folder.
          </p>
          <LinkButton onClick={useDifferentEmail}>Use a different email</LinkButton>
        </div>
      ) : (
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
              {submitting.active ? 'Sending…' : 'Email me a reset link'}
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
      )}

      <div className={styles.alternatives}>
        <p>
          Remembered it?{' '}
          <LinkButton {...faceFor('smiling')} onClick={() => onNavigate('sign-in')}>
            Back to sign in
          </LinkButton>
        </p>
      </div>
    </div>
  )
}

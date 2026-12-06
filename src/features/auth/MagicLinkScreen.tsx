import { useEffect, useRef, useState, type FormEvent } from 'react'
import { magicLinkSchema, validate, type FieldErrors } from '@shared/validation'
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
  const submitting = useBusy()
  const [sentTo, setSentTo] = useState<string>()
  // Expired or already used (Better-Auth can't tell them apart).
  const [linkDead, setLinkDead] = useState(arrivalError === 'INVALID_TOKEN')
  const captcha = useTurnstile()
  const watched = useWatchedForm(email, onEmailChange, linkDead ? 'sad' : undefined)
  const { serverError } = watched

  // Any other failure (e.g. the account couldn't be created): once, on arrival.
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
    setSentTo(email)
    void watched.succeed()
  }

  function startOver() {
    setSentTo(undefined)
    setLinkDead(false)
    setChecking(false)
    setFieldErrors({})
    watched.retry()
  }

  const heading = sentTo
    ? 'Check your inbox'
    : linkDead
      ? 'This link no longer works'
      : 'Sign in with a link'

  return (
    <div className={styles.screen} {...watched.screenProps}>
      <header className={styles.header}>
        <WatchingFace {...watched.faceProps} />
        <h1 className={styles.heading}>{heading}</h1>
        {!sentTo && !linkDead && (
          <p className={styles.lead}>
            Enter your email, and we'll send you a link that signs you in. No password needed.
          </p>
        )}
      </header>

      {sentTo ? (
        <div className={styles.done} role="status">
          {/* Every address gets a link (a new one gets an account when it's
              opened), so "we sent" is true for all and tells no one anything. */}
          <p>
            We sent a sign-in link to <strong>{sentTo}</strong>.
            <br />
            Open it, and you're signed in.
          </p>
          <p className={styles.doneNote}>
            The link works once, for 5 minutes.
            <br />
            Nothing there? Look in your spam folder.
          </p>
          <LinkButton onClick={startOver}>Use a different email</LinkButton>
        </div>
      ) : linkDead ? (
        <div className={styles.done} role="status">
          <p>
            A sign-in link works once, for 5 minutes.
            <br />
            This one has expired or was already used.
          </p>
          <Button fullWidth onClick={startOver}>
            Send me a new link
          </Button>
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
      )}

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

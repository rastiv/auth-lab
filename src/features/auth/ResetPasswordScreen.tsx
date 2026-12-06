import { useEffect, useState, type FormEvent } from 'react'
import { passwordHint } from '@shared/password-hint'
import { PASSWORD_MIN_LENGTH } from '@shared/password-policy'
import { resetPasswordSchema, validate, type FieldErrors } from '@shared/validation'
import { authClient } from '@/lib/auth-client'
import { Button, LinkButton } from '@/ui/Button'
import { useBusy } from '@/ui/useBusy'
import { faceFor } from '@/ui/face/face-links'
import { useWatchedForm } from '@/ui/face/useWatchedForm'
import { WatchingFace } from '@/ui/face/WatchingFace'
import { PasswordField } from '@/ui/TextField'
import { Toast } from '@/ui/Toast'
import styles from './AuthScreen.module.css'
import type { ScreenProps } from './screen-props'

/**
 * Where a password reset link lands. `token` is null when Better-Auth already
 * found the link dead (/reset-password?error=INVALID_TOKEN). No bot check
 * here: without a valid token the server stops before any hashing, and the
 * token is the proof.
 */
export function ResetPasswordScreen({
  token,
  onDone,
  onNavigate,
  email,
  onEmailChange,
}: ScreenProps & { token: string | null; onDone: () => void }) {
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  // As on sign-up: checked from the first submit on, then on every change.
  const [checking, setChecking] = useState(false)
  const submitting = useBusy()
  // Also when the link expires while the new password is being typed.
  const [linkDead, setLinkDead] = useState(token === null)
  const [changed, setChanged] = useState(false)
  const watched = useWatchedForm(email, onEmailChange, linkDead ? 'sad' : undefined)

  // Whose link this is: for password managers (the hidden username field
  // below), and so sign-in or a new link request comes already filled in.
  useEffect(() => {
    if (!token) return
    let current = true
    void fetch('/api/reset-password-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(async (response) => {
        if (!current) return
        if (response.status === 404) return setLinkDead(true)
        if (response.ok) onEmailChange(((await response.json()) as { email: string }).email)
      })
      // Only a nicety: without it the form still works.
      .catch(() => {})
    return () => {
      current = false
    }
  }, [token, onEmailChange])

  /** While typing (`live`), the hint counts down instead of an error, as on sign-up. */
  function check(form: HTMLFormElement, { live = false } = {}) {
    const errors = validate(resetPasswordSchema, Object.fromEntries(new FormData(form)))
    if (live) delete errors.password
    setFieldErrors(errors)
    return errors
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setChecking(true)
    if (Object.keys(check(event.currentTarget)).length > 0) {
      watched.fail()
      const field = event.currentTarget.elements.namedItem('password')
      if (field instanceof HTMLInputElement) field.focus()
      return
    }
    if (!token) return setLinkDead(true)
    submitting.start()
    const { error } = await authClient.resetPassword({
      newPassword: String(new FormData(event.currentTarget).get('password')),
      token,
    })
    await submitting.stop()
    // Expired or used up since the page opened: same screen as a dead link.
    if (error?.code === 'INVALID_TOKEN') return setLinkDead(true)
    if (error) return watched.serverError(error.message ?? 'Could not save it. Try again.')
    setChanged(true)
    void watched.succeed()
    onDone()
  }

  return (
    <div className={styles.screen} {...watched.screenProps}>
      <header className={styles.header}>
        <WatchingFace {...watched.faceProps} />
        <h1 className={styles.heading}>
          {changed
            ? 'Password changed'
            : linkDead
              ? 'This link no longer works'
              : 'Choose a new password'}
        </h1>
        {!changed && !linkDead && (
          <p className={styles.lead}>
            Once it's saved, every device signed in to your account is signed out.
          </p>
        )}
      </header>

      {changed ? (
        <div className={styles.done} role="status">
          <p>
            Your password was changed
            <br />
            and every device was signed out.
            <br />
            Sign in with the new one.
          </p>
        </div>
      ) : linkDead ? (
        <div className={styles.done} role="status">
          {/* Better-Auth deletes a used token, so "expired" and "used" look
              the same from here: the text covers both. */}
          <p>
            A reset link works once, for 1 hour.
            <br />
            This one has expired or was already used.
          </p>
          <Button fullWidth onClick={() => onNavigate('forgot-password')}>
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
            if (checking) check(event.currentTarget, { live: true })
          }}
          noValidate
        >
          {/* Password managers save a password under the username next to it;
              without one, the new password lands under no account. */}
          {email && (
            <input
              type="email"
              name="username"
              autoComplete="username"
              value={email}
              readOnly
              hidden
            />
          )}
          <PasswordField
            {...watched.passwordProps}
            label="New password"
            name="password"
            autoComplete="new-password"
            placeholder="Choose a new password"
            error={fieldErrors.password}
            hint={passwordHint(watched.passwordLength())}
            hintOk={watched.passwordLength() >= PASSWORD_MIN_LENGTH}
            required
          />
          {/* The toast drops down from the button, under it. */}
          <div className={`${styles.submit} ${styles.submitSpaced}`}>
            <Button type="submit" fullWidth busy={submitting.active}>
              {submitting.active ? 'Saving…' : 'Save new password'}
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
          {/* "Remembered it?" makes no sense once a new password is set. */}
          {!changed && 'Remembered it? '}
          <LinkButton {...faceFor('smiling')} onClick={() => onNavigate('sign-in')}>
            Back to sign in
          </LinkButton>
        </p>
      </div>
    </div>
  )
}

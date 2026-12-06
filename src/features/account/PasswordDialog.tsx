import { useState, type FormEvent } from 'react'
import { passwordHint } from '@shared/password-hint'
import { PASSWORD_MIN_LENGTH } from '@shared/password-policy'
import {
  changePasswordSchema,
  setPasswordSchema,
  validate,
  type FieldErrors,
} from '@shared/validation'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/ui/Button'
import { useBusy } from '@/ui/useBusy'
import { Dialog } from '@/ui/Dialog'
import { useWatchedForm } from '@/ui/face/useWatchedForm'
import { WatchingFace } from '@/ui/face/WatchingFace'
import { PasswordField } from '@/ui/TextField'
import styles from './Dialogs.module.css'

// The server's answers, each under the field it is about. Short: a field's
// error slot holds one line.
const SERVER_ERRORS: Record<string, { field: string; message: string }> = {
  INVALID_PASSWORD: { field: 'currentPassword', message: "That isn't your current password." },
  PASSWORD_COMPROMISED: { field: 'newPassword', message: 'Found in a data breach. Choose another one.' },
  PASSWORD_TOO_SHORT: { field: 'newPassword', message: 'Too short for the current rules.' },
  PASSWORD_TOO_LONG: { field: 'newPassword', message: 'Too long for the current rules.' },
  BREACH_CHECK_FAILED: { field: 'newPassword', message: "Couldn't check it for breaches. Try again." },
  PASSWORD_ALREADY_SET: { field: 'newPassword', message: 'This account already has a password.' },
  // The server's 24-hour rule for adding a password (worker/index.ts).
  SESSION_NOT_FRESH: { field: 'newPassword', message: 'Sign out and in again first, then retry.' },
}

const TEXT = {
  change: {
    heading: 'Change your password',
    lead: "You'll stay signed in here. Your other devices will be signed out.",
    submit: 'Change password',
    saving: 'Changing…',
    doneHeading: 'Password changed',
    doneLead: 'Your other devices were signed out, and we emailed you about the change.',
  },
  set: {
    heading: 'Add a password',
    lead: 'Then you can also sign in with your email and a password, and turn on two-factor authentication.',
    submit: 'Add password',
    saving: 'Adding…',
    doneHeading: 'Password added',
    doneLead: 'You can now sign in with your email and this password too.',
  },
}

const keepEmail = () => {}

/** Adding a password: no current one to confirm, the session is the proof (see worker/index.ts). */
async function addPassword(newPassword: string) {
  const response = await fetch('/api/set-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ newPassword }),
  })
  if (response.ok) return { error: null }
  const body = (await response.json().catch(() => ({}))) as { code?: string; message?: string }
  return { error: { ...body, status: response.status } }
}

/**
 * Change: needs the current password, so a stolen session alone can't lock
 * you out; this device stays signed in, every other one is signed out.
 * Set: for accounts made with Google, GitHub or a magic link.
 */
export function PasswordDialog({
  mode,
  email,
  onClose,
}: {
  mode: 'change' | 'set'
  email: string
  onClose: () => void
}) {
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  // As on the signed-out forms: checked from the first submit on.
  const [checking, setChecking] = useState(false)
  const saving = useBusy()
  const [done, setDone] = useState(false)
  const watched = useWatchedForm(email, keepEmail)
  const newLength = watched.passwordLength('newPassword')
  const text = TEXT[mode]

  /** While typing, the new password's hint counts down instead of an error. */
  function check(form: HTMLFormElement, { live = false } = {}) {
    const schema = mode === 'change' ? changePasswordSchema : setPasswordSchema
    const errors = validate(schema, Object.fromEntries(new FormData(form)))
    if (live) delete errors.newPassword
    setFieldErrors(errors)
    return errors
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    setChecking(true)
    const firstInvalid = Object.keys(check(form))[0]
    if (firstInvalid) {
      watched.fail()
      const field = form.elements.namedItem(firstInvalid)
      if (field instanceof HTMLInputElement) field.focus()
      return
    }
    const values = new FormData(form)
    const newPassword = String(values.get('newPassword'))
    saving.start()
    const { error } =
      mode === 'change'
        ? await authClient.changePassword({
            currentPassword: String(values.get('currentPassword')),
            newPassword,
            revokeOtherSessions: true,
          })
        : await addPassword(newPassword)
    await saving.stop()
    if (error) {
      const known = error.code ? SERVER_ERRORS[error.code] : undefined
      const message =
        known?.message ??
        (error.status === 429 ? 'Too many tries. Wait a few seconds.' : "That didn't work. Try again.")
      const field = known?.field ?? 'newPassword'
      setFieldErrors({ [field]: message })
      watched.fail()
      // A wrong current password goes (the new one stays: nothing's wrong with it).
      if (error.code === 'INVALID_PASSWORD') return watched.clearPassword(field)
      const input = form.elements.namedItem(field)
      if (input instanceof HTMLInputElement) input.focus()
      return
    }
    setDone(true)
    void watched.succeed()
  }

  return (
    <Dialog label={text.heading} onClose={onClose}>
      <div className={styles.screen} {...watched.screenProps}>
        <header className={styles.header}>
          <WatchingFace {...watched.faceProps} />
          <h2 className={styles.heading}>{done ? text.doneHeading : text.heading}</h2>
          <p className={styles.lead}>{done ? text.doneLead : text.lead}</p>
        </header>

        {done ? (
          <Button fullWidth onClick={onClose}>
            Done
          </Button>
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
            {/* For password managers: which account the new password belongs to. */}
            <input
              type="email"
              name="username"
              value={email}
              autoComplete="username"
              hidden
              readOnly
            />
            {mode === 'change' && (
              <PasswordField
                {...watched.passwordProps}
                label="Current password"
                name="currentPassword"
                autoComplete="current-password"
                error={fieldErrors.currentPassword}
              />
            )}
            <PasswordField
              {...watched.passwordProps}
              label="New password"
              name="newPassword"
              autoComplete="new-password"
              error={fieldErrors.newPassword}
              hint={passwordHint(newLength)}
              hintOk={newLength >= PASSWORD_MIN_LENGTH}
            />
            <div className={styles.submit}>
              <Button type="submit" fullWidth busy={saving.active}>
                {saving.active ? text.saving : text.submit}
              </Button>
            </div>
          </form>
        )}
      </div>
    </Dialog>
  )
}

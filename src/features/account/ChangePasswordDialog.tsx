import { useState, type FormEvent } from 'react'
import { passwordHint } from '@shared/password-hint'
import { PASSWORD_MIN_LENGTH } from '@shared/password-policy'
import { changePasswordSchema, validate, type FieldErrors } from '@shared/validation'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/ui/Button'
import { Dialog } from '@/ui/Dialog'
import { useWatchedForm } from '@/ui/face/useWatchedForm'
import { WatchingFace } from '@/ui/face/WatchingFace'
import { PasswordField } from '@/ui/TextField'
import styles from './Dialogs.module.css'

// The server's answers, each under the field it is about. Short: a field's
// error slot holds one line.
const SERVER_ERRORS: Record<string, { field: string; message: string }> = {
  INVALID_PASSWORD: { field: 'currentPassword', message: "That isn't your current password." },
  PASSWORD_COMPROMISED: {
    field: 'newPassword',
    message: 'Found in a data breach. Choose another one.',
  },
  PASSWORD_TOO_SHORT: { field: 'newPassword', message: 'Too short for the current rules.' },
}

const keepEmail = () => {}

/**
 * Needs the current password, so a stolen session alone can't lock you out.
 * This device stays signed in; every other session is revoked.
 */
export function ChangePasswordDialog({ email, onClose }: { email: string; onClose: () => void }) {
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  // As on the signed-out forms: checked from the first submit on.
  const [checking, setChecking] = useState(false)
  const [saving, setSaving] = useState(false)
  const [changed, setChanged] = useState(false)
  const watched = useWatchedForm(email, keepEmail)
  const newLength = watched.passwordLength('newPassword')

  /** While typing, the new password's hint counts down instead of an error. */
  function check(form: HTMLFormElement, { live = false } = {}) {
    const errors = validate(changePasswordSchema, Object.fromEntries(new FormData(form)))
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
    setSaving(true)
    const { error } = await authClient.changePassword({
      currentPassword: String(values.get('currentPassword')),
      newPassword: String(values.get('newPassword')),
      revokeOtherSessions: true,
    })
    setSaving(false)
    if (error) {
      const known = error.code ? SERVER_ERRORS[error.code] : undefined
      const message =
        known?.message ??
        (error.status === 429 ? 'Too many tries. Wait a few seconds.' : "Couldn't change it. Try again.")
      const field = known?.field ?? 'newPassword'
      setFieldErrors({ [field]: message })
      watched.fail()
      const input = form.elements.namedItem(field)
      if (input instanceof HTMLInputElement) input.focus()
      return
    }
    setChanged(true)
    void watched.succeed()
  }

  return (
    <Dialog label="Change your password" onClose={onClose}>
      <div className={styles.screen} {...watched.screenProps}>
        <header className={styles.header}>
          <WatchingFace {...watched.faceProps} />
          <h2 className={styles.heading}>{changed ? 'Password changed' : 'Change your password'}</h2>
          <p className={styles.lead}>
            {changed
              ? 'Your other devices were signed out, and we emailed you about the change.'
              : "You'll stay signed in here. Your other devices will be signed out."}
          </p>
        </header>

        {changed ? (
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
            <PasswordField
              {...watched.passwordProps}
              label="Current password"
              name="currentPassword"
              autoComplete="current-password"
              error={fieldErrors.currentPassword}
              autoFocus
            />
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
              <Button type="submit" fullWidth disabled={saving}>
                {saving ? 'Changing…' : 'Change password'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </Dialog>
  )
}

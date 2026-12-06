import { useState, type FormEvent } from 'react'
import type { TwoFactorMethod } from '@shared/two-factor'
import {
  backupCodeSchema,
  normalizeCode,
  oneTimeCodeSchema,
  validate,
  type FieldErrors,
} from '@shared/validation'
import { authClient } from '@/lib/auth-client'
import { Button, LinkButton } from '@/ui/Button'
import { useBusy } from '@/ui/useBusy'
import { Checkbox } from '@/ui/Checkbox'
import { CodeField } from '@/ui/CodeField'
import { faceFor } from '@/ui/face/face-links'
import { useWatchedForm } from '@/ui/face/useWatchedForm'
import { WatchingFace } from '@/ui/face/WatchingFace'
import { Toast } from '@/ui/Toast'
import styles from './AuthScreen.module.css'
import type { ScreenProps } from './screen-props'

// Better-Auth's codes, in plain words. Anything else shows its own message.
const ERROR_MESSAGES: Record<string, string> = {
  INVALID_CODE: "That code didn't work. Check it, or wait for the next one.",
  INVALID_BACKUP_CODE: "That backup code didn't work. Each one works only once.",
  OTP_HAS_EXPIRED: 'That code has expired. Send yourself a new one.',
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: 'Too many wrong codes. Sign in again to get a new try.',
  ACCOUNT_TEMPORARILY_LOCKED: 'Too many wrong codes. Your account is locked for 15 minutes.',
  INVALID_TWO_FACTOR_COOKIE: 'This sign-in took more than 10 minutes. Sign in again.',
}

/** The account's 2FA method, or a backup code instead of the app. */
type CodeKind = TwoFactorMethod | 'backup'

/**
 * The second step of a password sign-in for accounts with 2FA. The server
 * has no session yet: it waits for a valid code (the pending sign-in lasts
 * 10 minutes, and wrong codes are counted). Each kind is its own screen, so
 * the flow on the left matches it.
 */
export function TwoFactorChallenge({
  kind,
  onNavigate,
  email,
  onEmailChange,
}: ScreenProps & { kind: CodeKind }) {
  const isBackupCode = kind === 'backup'
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  // As on sign-in: checked from the first submit on, then on every change.
  const [checking, setChecking] = useState(false)
  const submitting = useBusy()
  const [resent, setResent] = useState(false)
  const watched = useWatchedForm(email, onEmailChange)
  const { serverError } = watched
  const schema = isBackupCode ? backupCodeSchema : oneTimeCodeSchema

  function codeOf(form: HTMLFormElement) {
    return normalizeCode(String(new FormData(form).get('code') ?? ''))
  }

  function check(form: HTMLFormElement) {
    const errors = validate(schema, { code: codeOf(form) })
    setFieldErrors(errors)
    return errors
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    setChecking(true)
    if (Object.keys(check(form)).length > 0) {
      watched.fail()
      const field = form.elements.namedItem('code')
      if (field instanceof HTMLInputElement) field.focus()
      return
    }
    const code = codeOf(form)
    // A signed cookie that skips this step on this browser for 30 days.
    const trustDevice = new FormData(form).get('trustDevice') === 'on'
    submitting.start()
    const { error } =
      kind === 'email'
        ? await authClient.twoFactor.verifyOtp({ code, trustDevice })
        : isBackupCode
          ? await authClient.twoFactor.verifyBackupCode({ code, trustDevice })
          : await authClient.twoFactor.verifyTotp({ code, trustDevice })
    // On success the session refetches and the app shows the account page;
    // the button keeps saying "Verifying…" until then.
    if (!error) return
    await submitting.stop()
    // Wrong, expired or used up: the code is no good any more.
    if (error.code && ERROR_MESSAGES[error.code]) watched.clearCode()
    void serverError(
      (error.code && ERROR_MESSAGES[error.code]) ?? error.message ?? 'Could not verify the code.',
    )
  }

  async function resend() {
    // A new code replaces the old one.
    const { error } = await authClient.twoFactor.sendOtp()
    if (error) return serverError(error.message ?? 'Could not send a new code. Try again.')
    setResent(true)
  }

  const lead =
    kind === 'email' ? (
      <>
        We {resent ? 'sent a new' : 'emailed a 6-digit'} code to{' '}
        <strong>{email || 'your email'}</strong>. It works for 5 minutes.
      </>
    ) : isBackupCode ? (
      'Enter one of the backup codes you saved when you turned on two-factor authentication.'
    ) : (
      'Open your authenticator app and enter the 6-digit code it shows for auth-lab.'
    )

  return (
    <div className={styles.screen} {...watched.screenProps}>
      <header className={styles.header}>
        <WatchingFace {...watched.faceProps} />
        <h1 className={styles.heading}>
          {isBackupCode ? 'Enter a backup code' : 'Enter your code'}
        </h1>
        <p className={styles.lead}>{lead}</p>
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
        <CodeField
          {...watched.codeProps}
          // A new key after a wrong code: empty boxes (see clearCode).
          key={watched.codeResets}
          label={isBackupCode ? 'Backup code' : 'Code'}
          name="code"
          mask={isBackupCode ? '*****-*****' : '999999'}
          error={fieldErrors.code}
          autoFocus
          required
        />
        <Checkbox
          className={styles.remember}
          name="trustDevice"
          label="Remember this device for 30 days"
        />
        {/* The toast drops down from the button, under it. */}
        <div className={styles.submit}>
          <Button type="submit" fullWidth busy={submitting.active}>
            {submitting.active ? 'Verifying…' : 'Verify'}
          </Button>
          {watched.toast && (
            <Toast key={watched.toast.id} message={watched.toast.message} {...watched.toastProps} />
          )}
        </div>
      </form>

      <div className={styles.alternatives}>
        {kind === 'email' ? (
          <p>
            Nothing there after a minute?{' '}
            <LinkButton {...faceFor('surprised')} onClick={resend}>
              Send a new code
            </LinkButton>
          </p>
        ) : isBackupCode ? (
          <p>
            Have your phone?{' '}
            <LinkButton {...faceFor('smiling')} onClick={() => onNavigate('two-factor-app')}>
              Use your authenticator app
            </LinkButton>
          </p>
        ) : (
          <p>
            Lost your phone?{' '}
            <LinkButton {...faceFor('empathetic')} onClick={() => onNavigate('two-factor-backup')}>
              Use a backup code
            </LinkButton>
          </p>
        )}
        <p>
          Not your account?{' '}
          <LinkButton {...faceFor('smiling')} onClick={() => onNavigate('sign-in')}>
            Back to sign in
          </LinkButton>
        </p>
      </div>
    </div>
  )
}

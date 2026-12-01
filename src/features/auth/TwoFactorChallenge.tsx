import { useState, type FormEvent } from 'react'
import type { TwoFactorMethod } from '@shared/two-factor'
import { authClient } from '@/lib/auth-client'

/**
 * Second step of a password sign-in for accounts with 2FA. The server has not
 * created a session yet: it waits for a valid code (10-minute window, failed
 * attempts counted in the database).
 */
export function TwoFactorChallenge({ method }: { method: TwoFactorMethod }) {
  const [useBackupCode, setUseBackupCode] = useState(false)
  const [error, setError] = useState<string>()
  const [status, setStatus] = useState<string>()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const code = String(form.get('code')).trim()
    // A signed cookie that skips this step on this browser for 30 days.
    const trustDevice = form.get('trustDevice') === 'on'
    const { error } =
      method === 'email'
        ? await authClient.twoFactor.verifyOtp({ code, trustDevice })
        : useBackupCode
          ? await authClient.twoFactor.verifyBackupCode({ code, trustDevice })
          : await authClient.twoFactor.verifyTotp({ code, trustDevice })
    // On success the session refetches and the app shows the signed-in view.
    setError(error?.message)
  }

  async function resend() {
    // A new code replaces the old one.
    const { error } = await authClient.twoFactor.sendOtp()
    setError(error?.message)
    setStatus(error ? undefined : 'We sent a new code.')
  }

  const numeric = method === 'email' || !useBackupCode

  return (
    <form onSubmit={handleSubmit}>
      <h2>Two-factor authentication</h2>
      <p>
        {method === 'email'
          ? 'We emailed you a 6-digit code. It expires in 5 minutes.'
          : useBackupCode
            ? 'Enter one of your backup codes. Each code works only once.'
            : 'Enter the 6-digit code from your authenticator app.'}
      </p>
      <input
        name="code"
        placeholder={numeric ? '123456' : 'Backup code'}
        autoComplete="one-time-code"
        inputMode={numeric ? 'numeric' : 'text'}
        pattern={numeric ? '[0-9]{6}' : undefined}
        required
      />
      <label>
        <input type="checkbox" name="trustDevice" /> Trust this device for 30 days
      </label>
      <button type="submit">Verify</button>
      {method === 'email' ? (
        <button type="button" onClick={resend}>
          Send a new code
        </button>
      ) : (
        <button
          type="button"
          onClick={() => {
            setUseBackupCode(!useBackupCode)
            setError(undefined)
          }}
        >
          {useBackupCode ? 'Use an authenticator code' : 'Use a backup code'}
        </button>
      )}
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  )
}

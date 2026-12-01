import { useState, type FormEvent } from 'react'
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@shared/password-policy'
import { authClient } from '@/lib/auth-client'
import { LINK_ERROR_MESSAGE } from './redirect-errors'

/** Where a password reset link lands (/reset-password?token=…). */
export function ResetPasswordScreen({ token, onDone }: { token: string; onDone: () => void }) {
  const [error, setError] = useState<string>()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const { error } = await authClient.resetPassword({
      newPassword: String(new FormData(event.currentTarget).get('password')),
      token,
    })
    if (!error) onDone()
    else setError(error.code === 'INVALID_TOKEN' ? LINK_ERROR_MESSAGE : error.message)
  }

  return (
    <form onSubmit={handleSubmit}>
      <h2>Choose a new password</h2>
      <input
        name="password"
        type="password"
        placeholder="New password"
        autoComplete="new-password"
        minLength={PASSWORD_MIN_LENGTH}
        maxLength={PASSWORD_MAX_LENGTH}
        required
      />
      <button type="submit">Set new password</button>
      {error && <p role="alert">{error}</p>}
      <p>
        <a href="/">Back to sign in</a>
      </p>
    </form>
  )
}

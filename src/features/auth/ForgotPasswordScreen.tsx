import { useState, type FormEvent } from 'react'
import { authClient } from '@/lib/auth-client'
import { useTurnstile } from '@/lib/use-turnstile'

export function ForgotPasswordScreen() {
  const [error, setError] = useState<string>()
  const [sentTo, setSentTo] = useState<string>()
  const captcha = useTurnstile()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const email = String(new FormData(event.currentTarget).get('email'))
    const { error } = await authClient.requestPasswordReset({
      email,
      redirectTo: '/reset-password',
      fetchOptions: { headers: captcha.headers },
    })
    captcha.reset()
    setError(error?.message)
    setSentTo(error ? undefined : email)
  }

  if (sentTo) {
    // Worded so it doesn't reveal whether the address has an account.
    return (
      <p>
        If an account exists for <strong>{sentTo}</strong>, we sent it a link to reset the
        password. It expires in 1 hour.
      </p>
    )
  }

  return (
    <form onSubmit={handleSubmit}>
      <h2>Forgot your password?</h2>
      <input name="email" type="email" placeholder="Email" required />
      {captcha.widget}
      <button type="submit" disabled={!captcha.token}>
        {captcha.token ? 'Email me a reset link' : 'Verifying…'}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}

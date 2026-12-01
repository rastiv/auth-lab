import { useState, type FormEvent } from 'react'
import { authClient } from '@/lib/auth-client'
import { useTurnstile } from '@/lib/use-turnstile'

export function MagicLinkScreen() {
  const [error, setError] = useState<string>()
  const [sentTo, setSentTo] = useState<string>()
  const captcha = useTurnstile()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const email = String(new FormData(event.currentTarget).get('email'))
    const { error } = await authClient.signIn.magicLink({
      email,
      callbackURL: '/',
      fetchOptions: { headers: captcha.headers },
    })
    captcha.reset()
    setError(error?.message)
    setSentTo(error ? undefined : email)
  }

  if (sentTo) {
    return (
      <p>
        Check your inbox: we sent a sign-in link to <strong>{sentTo}</strong>. It expires in 5
        minutes.
      </p>
    )
  }

  return (
    <form onSubmit={handleSubmit}>
      <h2>Sign in with a magic link</h2>
      <input name="email" type="email" placeholder="Email" required />
      {captcha.widget}
      <button type="submit" disabled={!captcha.token}>
        {captcha.token ? 'Email me a link' : 'Verifying…'}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}

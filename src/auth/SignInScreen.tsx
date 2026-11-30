import {
  useRef,
  useState,
  type FocusEvent,
  type FormEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import {
  email as emailSchema,
  signInSchema,
  validate,
  type FieldErrors,
} from '../../shared/validation'
import { authClient } from '../lib/auth-client'
import { useTurnstile } from '../lib/use-turnstile'
import { TwoFactorChallenge, type TwoFactorMethod } from '../TwoFactor'
import { Button, LinkButton } from '../ui/Button'
import { GitHubIcon, GoogleIcon } from '../ui/brand-icons'
import { Alert, Divider } from '../ui/Misc'
import { PasswordField, TextField } from '../ui/TextField'
import type { Screen } from './flows'
import styles from './SignInScreen.module.css'
import { faceFor } from './face-links'
import { WatchingFace } from './WatchingFace'

/** The `data-field` around a focused input or its button, e.g. "password". */
function fieldOf(target: EventTarget) {
  return target instanceof HTMLElement
    ? (target.closest<HTMLElement>('[data-field]')?.dataset.field ?? null)
    : null
}

export function SignInScreen({
  notice,
  onNavigate,
}: {
  /** A message from before this screen, e.g. a failed Google sign-in. */
  notice?: ReactNode
  onNavigate: (screen: Screen) => void
}) {
  const [error, setError] = useState<string>()
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  // Fields are checked from the first submit on, then on every change, so a
  // message disappears as soon as it's fixed (but none show while typing).
  const [checking, setChecking] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [twoFactorMethod, setTwoFactorMethod] = useState<TwoFactorMethod>()
  const captcha = useTurnstile()
  // What the face watches.
  const formRef = useRef<HTMLFormElement>(null)
  const [email, setEmail] = useState('')
  const [focus, setFocus] = useState<string | null>(null)
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [passwordLength, setPasswordLength] = useState(0)
  const [failed, setFailed] = useState(false)
  const [failures, setFailures] = useState(0)
  const [hovered, setHovered] = useState<HTMLElement | null>(null)

  function fail() {
    setFailed(true)
    setFailures((count) => count + 1)
  }

  function handleBlur(event: FocusEvent<HTMLFormElement>) {
    // Moving within the form is handled by the next onFocus.
    if (!event.currentTarget.contains(event.relatedTarget)) setFocus(null)
  }

  function handlePointerOver(event: PointerEvent<HTMLDivElement>) {
    // A tap is not a hover: on touch screens the face would stay stuck on a link.
    if (event.pointerType === 'touch' || !(event.target instanceof Element)) return
    setHovered(event.target.closest<HTMLElement>('[data-face]'))
  }

  function check(form: HTMLFormElement) {
    const errors = validate(signInSchema, Object.fromEntries(new FormData(form)))
    setFieldErrors(errors)
    return errors
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setChecking(true)
    const errors = check(event.currentTarget)
    const firstInvalid = Object.keys(errors)[0]
    if (firstInvalid) {
      fail()
      const field = event.currentTarget.elements.namedItem(firstInvalid)
      if (field instanceof HTMLInputElement) field.focus()
      return
    }
    const form = new FormData(event.currentTarget)
    setSubmitting(true)
    const { data, error } = await authClient.signIn.email({
      email: String(form.get('email')),
      password: String(form.get('password')),
      fetchOptions: { headers: captcha.headers },
    })
    captcha.reset()
    setSubmitting(false)
    // The password was right, but the account has 2FA: no session until a code.
    if (data && 'twoFactorRedirect' in data && data.twoFactorRedirect) {
      // Better-Auth lists "otp" for every account once email codes are
      // configured, so "totp" decides; the server won't email those accounts.
      // (The response has the list, but the client type doesn't declare it.)
      const { twoFactorMethods } = data as { twoFactorMethods?: string[] }
      if (twoFactorMethods?.includes('totp')) return setTwoFactorMethod('app')
      const { error } = await authClient.twoFactor.sendOtp()
      if (error) return setError(error.message)
      return setTwoFactorMethod('email')
    }
    if (error) fail()
    // A failed captcha is a 403 too, so match on the code.
    if (error?.code === 'EMAIL_NOT_VERIFIED') {
      setError('Your email is not verified yet. We sent you a new verification link.')
    } else {
      setError(error?.message)
    }
  }

  // No captcha: the provider authenticates the person, and nothing here sends
  // email or hashes a password.
  function signInWith(provider: 'github' | 'google') {
    authClient.signIn.social({ provider, callbackURL: '/', errorCallbackURL: '/' })
  }

  if (twoFactorMethod) {
    return (
      <div className="legacy">
        <TwoFactorChallenge method={twoFactorMethod} />
      </div>
    )
  }

  return (
    <div
      className={styles.screen}
      onPointerOver={handlePointerOver}
      onPointerLeave={() => setHovered(null)}
    >
      <header className={styles.header}>
        <h1 className={styles.visuallyHidden}>Sign in to auth-lab</h1>
        <WatchingFace
          form={formRef}
          state={{
            focus,
            email,
            emailValid: emailSchema.safeParse(email).success,
            passwordVisible,
            passwordLength,
            failed,
            hovered,
          }}
          failures={failures}
        />
      </header>

      {notice}

      <form
        ref={formRef}
        className={styles.form}
        onSubmit={handleSubmit}
        onChange={(event) => {
          setFailed(false)
          if (checking) check(event.currentTarget)
        }}
        onFocus={(event) => setFocus(fieldOf(event.target))}
        onBlur={handleBlur}
        noValidate
      >
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={fieldErrors.email}
          required
        />
        <PasswordField
          label="Password"
          name="password"
          autoComplete="current-password"
          placeholder="Your password"
          error={fieldErrors.password}
          onChange={(event) => setPasswordLength(event.target.value.length)}
          onVisibleChange={setPasswordVisible}
          labelAction={
            <LinkButton {...faceFor('empathetic')} onClick={() => onNavigate('forgot-password')}>
              Forgot password?
            </LinkButton>
          }
          required
        />
        {captcha.widget}
        <Button type="submit" fullWidth disabled={!captcha.token || submitting}>
          {!captcha.token ? 'Verifying you are human…' : submitting ? 'Signing in…' : 'Sign in'}
        </Button>
        {error && <Alert tone="error">{error}</Alert>}
      </form>

      <Divider>or continue with</Divider>

      <div className={styles.social}>
        <Button {...faceFor('smiling')} variant="secondary" onClick={() => signInWith('google')}>
          <GoogleIcon /> Google
        </Button>
        <Button {...faceFor('smiling')} variant="secondary" onClick={() => signInWith('github')}>
          <GitHubIcon /> GitHub
        </Button>
      </div>

      <div className={styles.alternatives}>
        <p>
          Prefer no password?{' '}
          <LinkButton {...faceFor('surprised')} onClick={() => onNavigate('magic-link')}>
            Email me a sign-in link
          </LinkButton>
        </p>
        <p>
          Don't have an account?{' '}
          <LinkButton {...faceFor('excited')} onClick={() => onNavigate('sign-up')}>
            Create one
          </LinkButton>
        </p>
      </div>
    </div>
  )
}

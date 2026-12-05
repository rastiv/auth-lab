import { KeyRound } from 'lucide-react'
import { useState, type ComponentType } from 'react'
import { authClient } from '@/lib/auth-client'
import { useTurnstile } from '@/lib/use-turnstile'
import { GitHubIcon, GoogleIcon } from '@/ui/brand-icons'
import { Button } from '@/ui/Button'
import { Alert } from '@/ui/Misc'
import styles from './Account.module.css'
import { ChangePasswordDialog } from './ChangePasswordDialog'
import { Section } from './Section'
import type { Account } from './use-accounts'

// Icons are sized by .rowIcon: the brand marks and Lucide's take different props.
const METHODS: { providerId: string; label: string; icon: ComponentType }[] = [
  { providerId: 'credential', label: 'Password', icon: KeyRound },
  { providerId: 'google', label: 'Google', icon: GoogleIcon },
  { providerId: 'github', label: 'GitHub', icon: GitHubIcon },
]

const UNLINK_ERRORS: Record<string, string> = {
  // Better-Auth only allows this within a day of signing in (session.freshAge).
  SESSION_NOT_FRESH:
    'Removing a sign-in method needs a recent sign-in. Sign out, sign in again, and retry.',
  FAILED_TO_UNLINK_LAST_ACCOUNT: "You can't remove your only sign-in method.",
}

/**
 * One row per sign-in method (each is a row in the account table). Only
 * actions that can work are shown: no "Remove" for the only method.
 */
export function SignInMethods({
  email,
  accounts,
  error: loadError,
  reload,
}: {
  email: string
  accounts: Account[] | undefined
  error: string | undefined
  reload: () => void
}) {
  const [error, setError] = useState<string>()
  const [changing, setChanging] = useState(false)

  async function unlink(account: Account) {
    const { error } = await authClient.unlinkAccount({ accountId: account.id })
    if (error) return setError(UNLINK_ERRORS[error.code ?? ''] ?? error.message)
    setError(undefined)
    reload()
  }

  // The server refuses to remove the last method too.
  const removable = (accounts?.length ?? 0) > 1
  const shownError = error ?? loadError

  return (
    <Section topic="methods" title="Sign-in methods">
      {!accounts ? (
        <p className={styles.note}>Loading…</p>
      ) : (
        <ul className={styles.list}>
          {METHODS.map(({ providerId, label, icon: Icon }) => {
            const account = accounts.find((a) => a.providerId === providerId)
            const isPassword = providerId === 'credential'
            return (
              <li key={providerId} className={styles.item}>
                <div className={styles.row}>
                  <span className={styles.rowIcon}>
                    <Icon />
                  </span>
                  <div className={styles.rowText}>
                    <p className={styles.rowTitle}>{label}</p>
                    {/* How to connect one is in "How it works": no "Connect"
                        button, a sign-in with the same verified email links it. */}
                    <p className={styles.rowMeta}>
                      {account ? (isPassword ? 'Set' : 'Connected') : isPassword ? 'Not set' : 'Not connected'}
                    </p>
                  </div>
                  <div className={styles.rowActions}>
                    {account && isPassword && (
                      <Button
                        variant="secondary"
                        size="sm"
                        data-topic="password"
                        onClick={() => setChanging(true)}
                      >
                        Change
                      </Button>
                    )}
                    {account && removable && (
                      <Button variant="secondary" size="sm" onClick={() => unlink(account)}>
                        Remove
                      </Button>
                    )}
                    {!account && isPassword && <SetPassword email={email} />}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {changing && <ChangePasswordDialog email={email} onClose={() => setChanging(false)} />}
      {shownError && (
        <div className={styles.message}>
          <Alert tone="error">{shownError}</Alert>
        </div>
      )}
    </Section>
  )
}

/**
 * Accounts created with Google, GitHub or a magic link have no password.
 * Setting one reuses the reset flow: the emailed link proves you own the address.
 */
function SetPassword({ email }: { email: string }) {
  const [error, setError] = useState<string>()
  const [sent, setSent] = useState(false)
  const captcha = useTurnstile()

  async function handleClick() {
    const { error } = await authClient.requestPasswordReset({
      email,
      redirectTo: '/reset-password',
      fetchOptions: { headers: captcha.headers },
    })
    captcha.reset()
    setError(error?.message)
    setSent(!error)
  }

  if (sent) return <span className={styles.rowMeta}>Check your inbox for the link.</span>

  return (
    <span className={styles.setPassword} data-topic="set-password">
      {captcha.widget}
      <Button variant="secondary" size="sm" onClick={handleClick} disabled={!captcha.token}>
        {captcha.token ? 'Set a password' : 'Verifying…'}
      </Button>
      {error && <span role="alert">{error}</span>}
    </span>
  )
}

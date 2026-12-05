import { KeyRound } from 'lucide-react'
import { useState, type ComponentType } from 'react'
import { authClient } from '@/lib/auth-client'
import { GitHubIcon, GoogleIcon } from '@/ui/brand-icons'
import { Button } from '@/ui/Button'
import { Alert } from '@/ui/Misc'
import styles from './Account.module.css'
import { PasswordDialog } from './PasswordDialog'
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
  const [dialog, setDialog] = useState<'change' | 'set'>()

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
                        onClick={() => setDialog('change')}
                      >
                        Change
                      </Button>
                    )}
                    {account && removable && (
                      <Button variant="secondary" size="sm" onClick={() => unlink(account)}>
                        Remove
                      </Button>
                    )}
                    {!account && isPassword && (
                      <Button
                        variant="secondary"
                        size="sm"
                        data-topic="set-password"
                        onClick={() => setDialog('set')}
                      >
                        Add a password
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {dialog && (
        <PasswordDialog
          mode={dialog}
          email={email}
          onClose={() => {
            setDialog(undefined)
            // An added password is a new row in the methods.
            if (dialog === 'set') reload()
          }}
        />
      )}
      {shownError && (
        <div className={styles.message}>
          <Alert tone="error">{shownError}</Alert>
        </div>
      )}
    </Section>
  )
}

import { useEffect, useState } from 'react'
import type { TwoFactorMethod } from '@shared/two-factor'
import { Switch } from '@/ui/Switch'
import styles from './Account.module.css'
import { Section } from './Section'
import { TurnOffTwoFactorDialog, TurnOnTwoFactorDialog } from './TwoFactorDialogs'

const METHOD_LABELS: Record<TwoFactorMethod, string> = {
  app: 'an authenticator app',
  email: 'a code by email',
}

/**
 * On/off switch for 2FA; each direction opens its dialog, and both ask for
 * the password. To change the method, turn 2FA off and on again.
 */
export function TwoFactorSetting({
  email,
  enabled,
  hasPassword,
}: {
  email: string
  enabled: boolean
  /** undefined while the sign-in methods load. */
  hasPassword: boolean | undefined
}) {
  const [method, setMethod] = useState<TwoFactorMethod>()
  const [dialog, setDialog] = useState<'on' | 'off'>()

  // The session only says whether 2FA is on, not which method.
  useEffect(() => {
    if (!enabled) return
    let ignore = false
    fetch('/api/two-factor-method')
      .then((response) => response.json() as Promise<{ method: TwoFactorMethod | null }>)
      .then((data) => {
        if (!ignore) setMethod(data.method ?? undefined)
      })
    return () => {
      ignore = true
    }
  }, [enabled])

  return (
    <Section topic="two-factor" title="Two-factor authentication">
      <Switch
        className={styles.switchRow}
        label="Ask for a code after my password"
        description={
          hasPassword === false
            ? 'It protects password sign-in: set a password first.'
            : enabled
              ? `On, with ${method ? METHOD_LABELS[method] : 'a code'}.`
              : 'Off.'
        }
        checked={enabled}
        onChange={() => setDialog(enabled ? 'off' : 'on')}
        disabled={!hasPassword}
      />
      {dialog === 'on' && (
        <TurnOnTwoFactorDialog email={email} onClose={() => setDialog(undefined)} />
      )}
      {dialog === 'off' && (
        <TurnOffTwoFactorDialog email={email} onClose={() => setDialog(undefined)} />
      )}
    </Section>
  )
}

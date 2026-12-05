import { useState } from 'react'
import { authClient } from '@/lib/auth-client'
import { Alert } from '@/ui/Misc'
import { Switch } from '@/ui/Switch'
import styles from './Account.module.css'
import { Section } from './Section'

/** On by default; worker/known-devices.ts decides which browsers are new. */
export function SignInAlerts({ enabled }: { enabled: boolean }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()

  async function toggle() {
    setSaving(true)
    // The session refetches on its own afterwards, which moves the switch.
    const { error } = await authClient.updateUser({ newDeviceAlerts: !enabled })
    setSaving(false)
    setError(error?.message)
  }

  return (
    <Section topic="alerts" title="Sign-in alerts">
      <Switch
        className={styles.switchRow}
        label="Email me about sign-ins from a new browser"
        description="So you can act at once if it wasn't you."
        checked={enabled}
        onChange={toggle}
        disabled={saving}
      />
      {error && (
        <div className={styles.message}>
          <Alert tone="error">{error}</Alert>
        </div>
      )}
    </Section>
  )
}

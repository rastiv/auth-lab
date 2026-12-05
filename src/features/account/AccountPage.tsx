import { LogOut } from 'lucide-react'
import { useState, type SyntheticEvent } from 'react'
import { INACTIVE_ACCOUNT_DAYS } from '@shared/account-cleanup'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/ui/Button'
import { ExplainerLayout } from '@/ui/ExplainerLayout'
import { EXPLAINER_ID } from '@/ui/explainer-id'
import styles from './Account.module.css'
import { ActiveCard, CARD_OF } from './active-card'
import { ACCOUNT_FLOWS, type Topic } from './flows'
import { SecurityActivity } from './SecurityActivity'
import { SignInAlerts } from './SignInAlerts'
import { SignInMethods } from './SignInMethods'
import { TwoFactorSetting } from './TwoFactorSetting'
import { useAccounts } from './use-accounts'

type User = (typeof authClient.$Infer.Session)['user']

// Matches ExplainerLayout's one-column breakpoint: the explainer is below the page.
const ONE_COLUMN = '(max-width: 900px)'

/**
 * What a signed-in person sees: how they sign in, 2FA, alerts, devices and
 * activity. Each card's "How it works" shows its explanation; opening a step
 * (e.g. "Change" for the password) shows that step's.
 */
export function AccountPage({ user }: { user: User }) {
  const [topic, setTopic] = useState<Topic>('session')
  const [signingOut, setSigningOut] = useState(false)
  const methods = useAccounts()
  const hasPassword = methods.accounts?.some((account) => account.providerId === 'credential')
  const activeCard = CARD_OF[topic] ?? topic

  // A toggle: pressing the explained card's button again goes back to the
  // page's own explanation (the session).
  function explainCard(card: Topic) {
    if (card === activeCard) return setTopic('session')
    setTopic(card)
    // In one column the explanation is under the page: take the reader there.
    if (window.matchMedia(ONE_COLUMN).matches) {
      document.getElementById(EXPLAINER_ID)?.scrollIntoView({ behavior: 'smooth' })
    }
  }

  // Opening a step inside a card explains that step (innermost data-topic),
  // without scrolling away from what was just opened.
  function explainStep(event: SyntheticEvent) {
    const owner = (event.target as Element).closest<HTMLElement>('[data-topic]')
    const step = owner?.dataset.topic as Topic | undefined
    if (step && CARD_OF[step]) setTopic(step)
  }

  async function signOut() {
    setSigningOut(true)
    // The session refetches and the app switches to the signed-out screens.
    const { error } = await authClient.signOut()
    if (error) setSigningOut(false)
  }

  return (
    <ExplainerLayout
      flow={ACCOUNT_FLOWS[topic]}
      wide
      header={
        <div className={styles.header}>
          <div className={styles.headerText}>
            <h1 className={styles.heading}>Your account</h1>
            <p className={styles.email}>{user.email}</p>
          </div>
          <Button variant="secondary" size="sm" onClick={signOut} disabled={signingOut}>
            <LogOut size={16} aria-hidden />
            {signingOut ? 'Signing out…' : 'Sign out'}
          </Button>
        </div>
      }
    >
      <ActiveCard value={{ card: activeCard, explain: explainCard }}>
        <div className={styles.page} onFocus={explainStep} onPointerDown={explainStep}>
          <SignInMethods {...methods} email={user.email} />
          <TwoFactorSetting
            email={user.email}
            enabled={user.twoFactorEnabled ?? false}
            hasPassword={hasPassword}
          />
          <SignInAlerts enabled={user.newDeviceAlerts ?? true} />
          <SecurityActivity />
          <p className={styles.demoNote}>
            auth-lab is a demo: an account is deleted after {INACTIVE_ACCOUNT_DAYS} days without a
            sign-in.
          </p>
        </div>
      </ActiveCard>
    </ExplainerLayout>
  )
}

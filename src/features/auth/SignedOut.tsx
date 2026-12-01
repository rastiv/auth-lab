import { useState, type ReactNode } from 'react'
import { LinkButton } from '@/ui/Button'
import { ForgotPasswordScreen } from './ForgotPasswordScreen'
import { AuthLayout } from './layout/AuthLayout'
import { FLOWS, type Screen } from './layout/flows'
import { MagicLinkScreen } from './MagicLinkScreen'
import { SignInScreen } from './SignInScreen'
import { SignUpScreen } from './SignUpScreen'

/** The signed-out screens: one form on the right, its flow on the left. */
export function SignedOut({ error, notice }: { error?: string; notice?: ReactNode }) {
  const [screen, setScreen] = useState<Screen>('sign-in')

  return (
    <AuthLayout flow={FLOWS[screen]}>
      {screen === 'sign-in' ? (
        <SignInScreen error={error} notice={notice} onNavigate={setScreen} />
      ) : screen === 'sign-up' ? (
        <SignUpScreen onNavigate={setScreen} />
      ) : (
        <div className="legacy">
          {screen === 'forgot-password' && <ForgotPasswordScreen />}
          {screen === 'magic-link' && <MagicLinkScreen />}
          <LinkButton onClick={() => setScreen('sign-in')}>Back to sign in</LinkButton>
        </div>
      )}
    </AuthLayout>
  )
}

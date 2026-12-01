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
  const [email, setEmail] = useState('')
  const shared = { onNavigate: setScreen, email, onEmailChange: setEmail }

  return (
    <AuthLayout flow={FLOWS[screen]}>
      {screen === 'sign-in' ? (
        <SignInScreen {...shared} error={error} notice={notice} />
      ) : screen === 'sign-up' ? (
        <SignUpScreen {...shared} />
      ) : screen === 'forgot-password' ? (
        <ForgotPasswordScreen {...shared} />
      ) : (
        <div className="legacy">
          <MagicLinkScreen />
          <LinkButton onClick={() => setScreen('sign-in')}>Back to sign in</LinkButton>
        </div>
      )}
    </AuthLayout>
  )
}

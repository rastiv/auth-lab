import { useState } from 'react'
import { ExplainerLayout } from '@/ui/ExplainerLayout'
import { FLOWS, type Screen } from './flows'
import { ForgotPasswordScreen } from './ForgotPasswordScreen'
import { MagicLinkScreen } from './MagicLinkScreen'
import { ResetPasswordScreen } from './ResetPasswordScreen'
import { SignInScreen } from './SignInScreen'
import { SignUpScreen } from './SignUpScreen'
import { TwoFactorChallenge } from './TwoFactorChallenge'

/** The reset link's address (and its token) means nothing once it's done or left. */
function leaveResetAddress() {
  if (window.location.pathname !== '/') window.history.replaceState(null, '', '/')
}

/** The signed-out screens: one form on the right, its flow on the left. */
export function SignedOut({
  error,
  magicLinkError,
  resetLink,
  onPasswordReset,
  onLeaveReset,
}: {
  error?: string
  /** A sign-in link that failed (e.g. expired) came back with this code. */
  magicLinkError?: string
  /** Opened from a password reset email; `token` is null if the link is dead. */
  resetLink?: { token: string | null }
  /** The new password is saved (and every session revoked). */
  onPasswordReset: () => void
  /** Moved on from the reset screen to another one. */
  onLeaveReset: () => void
}) {
  const [screen, setScreen] = useState<Screen>(
    resetLink ? 'reset-password' : magicLinkError ? 'magic-link' : 'sign-in',
  )
  const [email, setEmail] = useState('')

  function navigate(next: Screen) {
    if (screen === 'reset-password') {
      // A reload on the next screen shouldn't bring the reset screen back.
      leaveResetAddress()
      onLeaveReset()
    }
    setScreen(next)
  }

  const shared = { onNavigate: navigate, email, onEmailChange: setEmail }

  return (
    <ExplainerLayout flow={FLOWS[screen]}>
      {screen === 'sign-in' ? (
        <SignInScreen {...shared} error={error} />
      ) : screen === 'sign-up' ? (
        <SignUpScreen {...shared} />
      ) : screen === 'forgot-password' ? (
        <ForgotPasswordScreen {...shared} />
      ) : screen === 'reset-password' ? (
        <ResetPasswordScreen
          {...shared}
          token={resetLink?.token ?? null}
          onDone={() => {
            // The token is spent: a reload would only find a dead link.
            leaveResetAddress()
            onPasswordReset()
          }}
        />
      ) : // Keys: switching between the code screens starts each one afresh
      // (empty field, no errors) instead of React reusing the previous one.
      screen === 'two-factor-app' ? (
        <TwoFactorChallenge key={screen} {...shared} kind="app" />
      ) : screen === 'two-factor-email' ? (
        <TwoFactorChallenge key={screen} {...shared} kind="email" />
      ) : screen === 'two-factor-backup' ? (
        <TwoFactorChallenge key={screen} {...shared} kind="backup" />
      ) : (
        <MagicLinkScreen {...shared} error={magicLinkError} />
      )}
    </ExplainerLayout>
  )
}

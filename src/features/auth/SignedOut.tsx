import { useState } from 'react'
import { ClipSwap } from '@/ui/ClipSwap'
import { ExplainerLayout, FormCard } from '@/ui/ExplainerLayout'
import { FaceStage } from '@/ui/face/FaceStage'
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

  // Each screen is its own layer (keyed by it): switching between the code
  // screens starts each one afresh (empty field, no errors).
  function render(shown: Screen) {
    switch (shown) {
      case 'sign-in':
        return <SignInScreen {...shared} error={error} />
      case 'sign-up':
        return <SignUpScreen {...shared} />
      case 'forgot-password':
        return <ForgotPasswordScreen {...shared} />
      case 'reset-password':
        return (
          <ResetPasswordScreen
            {...shared}
            token={resetLink?.token ?? null}
            onDone={() => {
              // The token is spent: a reload would only find a dead link.
              leaveResetAddress()
              onPasswordReset()
            }}
          />
        )
      case 'two-factor-app':
        return <TwoFactorChallenge {...shared} kind="app" />
      case 'two-factor-email':
        return <TwoFactorChallenge {...shared} kind="email" />
      case 'two-factor-backup':
        return <TwoFactorChallenge {...shared} kind="backup" />
      case 'magic-link':
        return <MagicLinkScreen {...shared} error={magicLinkError} />
    }
  }

  // The next form opens over the last one from where you clicked; the face
  // lies over both (FaceStage) and glides to its place in the next one.
  return (
    <ExplainerLayout flow={FLOWS[screen]}>
      <FaceStage>
        <ClipSwap current={screen}>
          {(shown, leaving) => <FormCard faded={leaving}>{render(shown)}</FormCard>}
        </ClipSwap>
      </FaceStage>
    </ExplainerLayout>
  )
}

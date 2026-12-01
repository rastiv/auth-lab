import { useState } from 'react'
import { AccountPage } from '@/features/account/AccountPage'
import { redirectErrorMessage } from '@/features/auth/redirect-errors'
import { ResetPasswordScreen } from '@/features/auth/ResetPasswordScreen'
import { SignedOut } from '@/features/auth/SignedOut'
import { authClient } from '@/lib/auth-client'
import { Alert } from '@/ui/Misc'

const params = new URLSearchParams(window.location.search)
const errorMessage = redirectErrorMessage(params)
// A valid password reset link lands on /reset-password?token=...
const initialResetToken = window.location.pathname === '/reset-password' ? params.get('token') : null

/** Picks what to show: a reset link's form, the account, or the sign-in screens. */
function App() {
  const { data: session, isPending, isRefetching } = authClient.useSession()
  const [resetToken, setResetToken] = useState(initialResetToken)
  const [passwordReset, setPasswordReset] = useState(false)

  function handlePasswordReset() {
    // Drop the spent token from the address bar and history.
    window.history.replaceState(null, '', '/')
    setResetToken(null)
    setPasswordReset(true)
    // The server just revoked every session, but /reset-password isn't one of
    // the paths that make useSession refetch on its own.
    authClient.$store.notify('$sessionSignal')
  }

  // While signed out, every session refetch (e.g. after sign-up) also reports
  // isPending; only block the UI on the first load so forms keep their state.
  if (isPending && !isRefetching) return null

  if (resetToken) {
    return (
      <main className="legacy legacy-page">
        <ResetPasswordScreen token={resetToken} onDone={handlePasswordReset} />
      </main>
    )
  }

  if (session) return <AccountPage user={session.user} />

  const notice = passwordReset ? (
    <Alert tone="success">
      Your password was changed and every session was signed out. Sign in with the new password.
    </Alert>
  ) : undefined

  return <SignedOut error={errorMessage} notice={notice} />
}

export default App

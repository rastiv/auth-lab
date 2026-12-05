import { useState } from 'react'
import { AccountPage } from '@/features/account/AccountPage'
import { redirectErrorMessage } from '@/features/auth/redirect-errors'
import { SignedOut } from '@/features/auth/SignedOut'
import { authClient } from '@/lib/auth-client'

const params = new URLSearchParams(window.location.search)
// A password reset link lands on /reset-password: with ?token=… while it's
// valid, with ?error=INVALID_TOKEN once it has expired or been used. Its
// own screen explains a dead link, so that error isn't a sign-in error.
const resetLink =
  window.location.pathname === '/reset-password' ? { token: params.get('token') } : undefined
// A sign-in link that failed (expired, used) lands on /magic-link?error=…,
// and its own screen explains it. Nothing secret in that address, so it goes
// at once: a reload shouldn't show the error again.
const magicLinkError =
  window.location.pathname === '/magic-link' ? (params.get('error') ?? undefined) : undefined
if (window.location.pathname === '/magic-link') window.history.replaceState(null, '', '/')
const errorMessage = resetLink || magicLinkError ? undefined : redirectErrorMessage(params)

/** Picks what to show: the account, or the signed-out screens. */
function App() {
  const { data: session, isPending, isRefetching } = authClient.useSession()
  // A valid reset link wins over a session until you move on from its screen:
  // the form (and then "Password changed") must show even if this browser is
  // still signed in.
  const [resetting, setResetting] = useState(Boolean(resetLink?.token))

  // While signed out, every session refetch (e.g. after sign-up) also reports
  // isPending; only block the UI on the first load so forms keep their state.
  if (isPending && !isRefetching) return null

  if (session && !resetting) return <AccountPage user={session.user} />

  return (
    <SignedOut
      error={errorMessage}
      magicLinkError={magicLinkError}
      resetLink={resetLink}
      // The server just revoked every session, but /reset-password isn't one
      // of the paths that make useSession refetch on its own.
      onPasswordReset={() => authClient.$store.notify('$sessionSignal')}
      onLeaveReset={() => setResetting(false)}
    />
  )
}

export default App

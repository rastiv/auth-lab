import { authClient } from '@/lib/auth-client'
import { SecurityActivity } from './SecurityActivity'
import { SignInAlerts } from './SignInAlerts'
import { SignInMethods } from './SignInMethods'

type User = (typeof authClient.$Infer.Session)['user']

/** What a signed-in person sees: how they sign in, alerts, and activity. */
export function AccountPage({ user }: { user: User }) {
  return (
    <main className="legacy legacy-page">
      <h1>auth-lab</h1>
      <p>
        Signed in as <strong>{user.email}</strong>
      </p>
      <button onClick={() => authClient.signOut()}>Sign out</button>
      <SignInMethods email={user.email} twoFactorEnabled={user.twoFactorEnabled ?? false} />
      <SignInAlerts enabled={user.newDeviceAlerts ?? true} />
      <SecurityActivity />
      <footer>
        <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a>
      </footer>
    </main>
  )
}

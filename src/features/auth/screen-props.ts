import type { Screen } from './layout/flows'

/** What every signed-out screen gets from SignedOut. */
export type ScreenProps = {
  onNavigate: (screen: Screen) => void
  /**
   * Shared by the screens, so an address typed on one is already filled in on
   * the next (e.g. sign-in, then "Forgot password?"). Kept in memory only.
   */
  email: string
  onEmailChange: (email: string) => void
}

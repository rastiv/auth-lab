import { authClient } from '@/lib/auth-client'
import { GitHubIcon, GoogleIcon } from '@/ui/brand-icons'
import { Button } from '@/ui/Button'
import { faceFor } from '@/ui/face/face-links'
import { Divider } from '@/ui/Misc'
import styles from './AuthScreen.module.css'

// No captcha: the provider authenticates the person, and nothing here sends
// email or hashes a password. The same call signs in or creates the account.
function continueWith(provider: 'github' | 'google') {
  authClient.signIn.social({ provider, callbackURL: '/', errorCallbackURL: '/' })
}

/** "or continue with" Google and GitHub: for signing in and signing up alike. */
export function SocialButtons() {
  return (
    <>
      <Divider>or continue with</Divider>
      <div className={styles.social}>
        <Button {...faceFor('smiling')} variant="secondary" onClick={() => continueWith('google')}>
          <GoogleIcon /> Google
        </Button>
        <Button {...faceFor('smiling')} variant="secondary" onClick={() => continueWith('github')}>
          <GitHubIcon /> GitHub
        </Button>
      </div>
    </>
  )
}

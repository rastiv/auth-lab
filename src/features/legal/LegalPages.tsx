import { INACTIVE_ACCOUNT_DAYS, UNVERIFIED_ACCOUNT_HOURS } from '@shared/account-cleanup'
import { AUTH_EVENT_RETENTION_DAYS } from '@shared/auth-events'
import { LegalLayout } from './LegalLayout'

const CONTACT_EMAIL = 'rastiv.bg@gmail.com'

export function PrivacyPolicy() {
  return (
    <LegalLayout title="Privacy policy" updated="5 December 2026">
      <p>
        auth-lab is an open-source reference implementation of modern authentication by Raycho
        Ivanov. Every sign-in method runs for real, and the trade-offs behind each one are
        explained. It is not a commercial service.
      </p>

      <h2>What is stored</h2>
      <ul>
        <li>
          <strong>Your account:</strong> email address and whether it is verified. A name and a
          profile picture URL only if Google or GitHub provides them: signing up here doesn't ask
          for a name.
        </li>
        <li>
          <strong>How you sign in:</strong> a hash of your password (never the password itself).
          For Google or GitHub, your account ID there and encrypted access tokens. Only your basic
          profile and email address are requested from them.
        </li>
        <li>
          <strong>Two-factor authentication</strong> (if you turn it on): your authenticator
          secret and backup codes, encrypted.
        </li>
        <li>
          <strong>Sessions:</strong> a session cookie, and the IP address and browser of each
          signed-in session. If you tick "Remember this device" when entering a two-factor code,
          a cookie lets that browser skip the code for 30 days.
        </li>
        <li>
          <strong>Account activity:</strong> sign-ins, failed sign-in attempts, sign-outs and
          security changes (such as a new password), each with the time, the browser and
          operating system, and the approximate city, country and network provider. No IP
          address is kept in this log. You can see it under "Recent activity"; it is deleted after{' '}
          {AUTH_EVENT_RETENTION_DAYS} days.
        </li>
        <li>
          <strong>Browsers you sign in from:</strong> a cookie with a random identifier, of which
          only a hash is stored, so we can email you when your account is signed in to from a new
          browser (you can turn these emails off). It is deleted after 400 days without a sign-in.
        </li>
        <li>
          <strong>Rate limiting:</strong> for requests to sign in, sign up or send an email, your
          IP address with a counter, to slow down password guessing and inbox flooding. It
          counts for at most a minute and is deleted within a day.
        </li>
        <li>
          <strong>Email links and codes:</strong> short-lived tokens for verification, sign-in and
          password reset links, and two-factor codes sent by email (stored only as a hash). They
          expire within an hour; email codes within 5 minutes.
        </li>
      </ul>

      <h2>Why</h2>
      <p>
        Only to let you sign in and to demonstrate how authentication works. There are no ads,
        no analytics and no tracking cookies. Your data is never sold or shared for marketing.
      </p>
      <p>
        The activity log is for your security: it lets you spot a sign-in that wasn't you. Under
        the GDPR, this is a legitimate interest (Art. 6(1)(f)).
      </p>

      <h2>Services that process your data</h2>
      <ul>
        <li>
          <strong>Cloudflare:</strong> hosting, database and bot protection (Turnstile).
        </li>
        <li>
          <strong>Resend:</strong> sends the emails.
        </li>
        <li>
          <strong>Google and GitHub:</strong> only if you choose to sign in with them.
        </li>
        <li>
          <strong>Have I Been Pwned:</strong> when you choose a password, we check that it hasn't
          leaked in a known data breach. Only the first 5 characters of its SHA-1 hash are sent:
          never the password itself, and nothing that identifies you.
        </li>
      </ul>

      <h2>How long</h2>
      <p>
        This is a demo. An account is deleted with all its data after {INACTIVE_ACCOUNT_DAYS} days
        without a sign-in, and a sign-up whose email address was never verified after{' '}
        {UNVERIFIED_ACCOUNT_HOURS} hours. Accounts may also be deleted at any other time.
      </p>

      <h2>Your rights</h2>
      <p>
        To see or delete your data, email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </LegalLayout>
  )
}

export function TermsOfService() {
  return (
    <LegalLayout title="Terms of service" updated="20 November 2026">
      <ul>
        <li>
          auth-lab is a live demonstration, provided as is, without any guarantee of
          availability.
        </li>
        <li>Don't use it for anything important: accounts may be deleted at any time.</li>
        <li>
          Don't abuse it: no automated sign-ups, spam, or attempts to break into other
          people's accounts.
        </li>
        <li>
          Your data is handled as described in the <a href="/privacy">privacy policy</a>.
        </li>
      </ul>
      <h2>Questions</h2>
      <p>
        Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </LegalLayout>
  )
}

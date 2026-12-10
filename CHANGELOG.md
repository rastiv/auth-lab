# Changelog

All notable changes to https://auth.rastiv.dev are documented here. Versions follow
[Semantic Versioning](https://semver.org/): patch = fixes, minor = new features or screens,
major = a change that breaks existing accounts or sign-in flows.

## Unreleased

- The password check in a trace no longer shows "<1 ms". Cloudflare Workers stop the clock while code only computes
  (a guard against timing attacks), so PBKDF2 always read about 0 ms in production. Server-Timing now reports the
  step without a time, and the table in "Recent activity" shows "CPU", with a tooltip giving the cost measured
  separately (about 15 ms of CPU per 100,000 rounds). Older events show "CPU" too.
- The trace table's times are a little smaller (13px instead of 14px), and "hidden" and "CPU" are no longer in italics.
- The face is only on the sign-in screens now: the account page's dialogs (password, turning two-factor
  authentication on or off, backup codes) no longer have one, so it stays special.
- Fix: turning on an authenticator app could be logged as a sign-in ("Signed in with password + authenticator app",
  its trace showing "Sign-in on hold: Skipped") when the browser still held another sign-in waiting for its code
  (that cookie lasts 10 minutes). It could also send a new-device alert, and a wrong code put a "wrong code" event
  in the log of the account on hold. Now the session decides, as in Better-Auth itself: a signed-in user is
  setting up.
- Dialogs: a heading that wraps has tighter lines and keeps clear of the close button, which is a little smaller
  (32px instead of 36px).

## 1.2.1

- Fix: 1.2.0 could not be deployed. When a Worker is uploaded, Cloudflare runs its global scope without bindings, and
  the live trace wrapped the database binding there; it now reads the binding on first use.

## 1.2.0

- Sign-in answers with a standard Server-Timing header (visible in your browser's developer tools, under Timing):
  the steps the server ran (rate limit, Turnstile, user lookup, PBKDF2, session or a two-factor code) and how long
  the ones took whose cost does not depend on the account. A wrong password and an unknown email give the same
  steps, and the user lookup shows no time, so the header never tells whether an account exists.
- The activity log keeps that trace with each sign-in event (new `trace` column in `auth_event`, migration 0005), so
  it can be shown later from "Recent activity". Older events have none. `/api/activity` returns it with each event;
  the trace's step names are shared by the server and the page (`shared/trace.ts`).
- In "Recent activity", a password sign-in (or a failed one) is a row you can open (an arrow, a light background on
  hover). It shows a table of what the server did for that request, step by step, with the real times. Steps that
  never ran show faint (skipped or not reached), the account lookup's time stays hidden, and a failed sign-in says
  why in red. The second line of every account-page row is a little smaller (12px).
- Sign-up is traced too ("Account created with password" opens its table): rate limit, bot check, address check,
  breach check and hashing. A taken address takes exactly the same steps, so the trace can't tell whether it was new.
- Two-factor sign-ins are traced too: the sign-in on hold, the code check (authenticator app, email code or backup
  code) and the session; a wrong code stops before the session and says so. Turning on an authenticator app is traced
  as well. Each endpoint now lists the steps it may report, so no other work can slip into a trace.
- Opening a magic link is traced too: the link check (its token, stored only as a hash), the account and the session.
  The link answers with a redirect, so only the activity log shows it; a new and a known address take the same steps.
- Signing in with Google or GitHub is traced too: the state check, the code swapped for a token, GitHub's profile
  request (Google's profile comes inside its signed ID token), the account and the session. It also opens from
  "Account created with ..." and "Sign-in method added: ...".
- The rest of Recent activity's sign-ins and password events are traced too: the link in the sign-up email,
  changing the password (PBKDF2 twice: the current one, then the new one), resetting it with an emailed link, and
  adding a password to a Google, GitHub or magic-link account.
- Build setup only, nothing changes on the site: morphico 1.8.0 no longer needs an exception from pnpm's minimum
  release age.

## 1.1.0

- Sign in is explained as an animated sequence diagram: browser, server, database and Turnstile, with each step's
  requests drawn one after another and its caption below. It plays once, and can be paused, stepped through or
  replayed. It also shows a step the list left out: the rate limit (5 tries a minute per IP address).
- Sign up is explained the same way, with Have I Been Pwned and Resend as two more parties. It adds two steps the
  list left out: the rate limit, and the check for an address that already has an account (the same answer either
  way, so no one can probe).
- Magic link is explained the same way, both halves: asking for a link (rate limit, bot check, the token stored
  only as a SHA-256 hash, the email through Resend) and opening it (the token used up, then the session cookie).
  It also shows the defence against account pre-hijacking: if someone signed up with your address without
  verifying it, their password and sessions are deleted before you get a session.
- Forgot password and choosing a new one are explained the same way, one half each: asking for a reset link (rate
  limit, bot check, the token stored only as a SHA-256 hash, the same answer for any address, the email sent in the
  background) and saving the new password (breach check, PBKDF2, every session deleted, an email that it changed).
- The three two-factor sign-in screens (authenticator app, email code, backup code) are explained the same way:
  the session the password earned is deleted and a pending sign-in kept instead, then the code goes from your phone,
  your inbox or your saved list to the server, is checked against the encrypted secret, the hashed code or the
  encrypted list, and only then is there a session.
- The steps of a diagram are marked with their icons instead of numbers, and the step card's title and caption
  change like the explanation's title below it.

## 1.0.2

- Sign in and sign up fit on a shorter window without scrolling (from about 780px high): the form starts closer to
  the top of its card, the explanation panel lines up with it, and the sign-up consent fits on one line.
- The explanation steps no longer jump up while they come in when the subtitle under them changes between one and
  two lines: the title block always keeps room for two.
## 1.0.1

- When Cloudflare asks for the "Verify you are human" click, the face no longer slides down onto the heading, and
  the checkbox is as wide as the fields, with room above the submit button. It also follows the theme toggle
  instead of keeping the theme it was drawn in.

## 1.0.0

- New design for every signed-out screen: sign in, sign up, forgot password, reset password and magic link. Each
  form sits next to a panel that explains, step by step, what happens behind it; light and dark theme; self-hosted
  Open Sans (no requests to Google Fonts).
- A face above each form watches what you type, reacts to links and errors, and nods when something succeeds.
- Errors: field errors appear under the field without moving the layout; server errors drop down in a toast under
  the submit button.
- Password policy (NIST SP 800-63B rev. 4): at least 15 characters, at most 128, no composition rules, and every new
  password is checked against known breaches (Have I Been Pwned, k-anonymity; if the check is down, setting the password fails rather than skipping it).
  Existing shorter passwords still sign in.
- Sign up asks only for email and password (no name field) and shows a live length hint; signing up with a taken
  address emails that address's owner instead of revealing that the account exists.
- The email address is shared across the signed-out screens, so it is typed once.
- Reset password and magic link: an expired or used link gets its own "This link no longer works" screen with a way
  to get a new one; a successful reset shows "Password changed" in place. The reset form carries a hidden username,
  so password managers save the new password under the right account.
- Forgot password and magic link answer the same for every address, so they don't reveal who has an account.
- Emails: one shared, hand-written layout for all seven emails (logo, card, button, a "Didn't ask for this?" note,
  plain-text fallback link); 2FA codes never appear in the inbox preview.
- Two-factor sign-in: separate screens for the authenticator app, the emailed code and a backup code, each with its
  own step-by-step explanation. The code is typed into a row of boxes (one per character; pasting "123 456" or a
  backup code without its dash works), and Better-Auth's errors (wrong code, expired code, too many tries, locked
  account) are shown in plain words. "Remember this device for 30 days" is a checkbox.
- New design for the account page, in the same two panels as sign-in, in the style of a settings page: sign-in
  methods, two-factor authentication, sign-in alerts, signed-in devices and recent activity, each a heading over one
  box of short rows that offers only the actions that can work. Each heading has a "How it works" link that shows
  its explanation in the side panel (and scrolls to it on phones). Changing the password and turning 2FA on or off
  open a dialog in the style of the sign-in screens, face included; 2FA setup shows the key under the QR code for when
  scanning isn't possible, and the backup codes can be copied at once.
- Accounts made with Google, GitHub or a magic link add a password in a dialog on the account page, with no email
  round trip (signing in already proved the address). It needs a sign-in from the last 24 hours, the new password is
  checked against known breaches like every other one, and the owner gets an email about it.
- Activity: a magic-link sign-up is now logged as "Account created", and a password added later as a new sign-in
  method (it was logged as "Account created").
- Privacy policy and terms in the new design (a reading card with the brand, theme toggle and a way back). The
  privacy policy now also covers the "Remember this device" cookie and two-factor codes sent by email, and says
  that a name is only stored when Google or GitHub provides one.
- Rate limiting now actually limits: the counts are kept in D1 (one count per IP and path everywhere) instead of
  each Worker isolate's memory, which Cloudflare spreads over many isolates. Stricter limits where an email is sent
  (magic link, sign-up, 2FA email code: 3 a minute) and for password sign-in (5 a minute); session checks are not
  counted. Rows hold an IP address, so the daily cron deletes any older than an hour; the privacy policy says so.
  Needs the 0004_rate_limit migration.
- Abandoned demo accounts are deleted by the daily cron, with all their data: sign-ups never verified within 24
  hours, and accounts with no sign-in (or use of a session) for 7 days. The account page and the privacy policy
  say so.
- Tests: Vitest inside workerd (`@cloudflare/vitest-plugin`) with a D1 per test file built from the migrations;
  26 tests for PBKDF2, the breach check, sign-up and sign-in, rate limiting, adding a password and deleting
  abandoned accounts. CI runs them on every pull request and before every deploy.
- README: what auth-lab does, the decisions behind it, the stack, and how to run, test and release it.
- MIT license.
- The face's pupils are cut out of its eyes (morphico 1.8 `pupilColor: 'transparent'`), so whatever is behind it shows
  through, instead of being painted the card's colour by a CSS override.
- Buttons that wait for the server keep their colour and focus, show a spinner and a light sweep, and roll the new
  label in from below. They stay busy for at least half a second, so a fast answer doesn't flash past. The bot
  check no longer shows in the button ("Verifying you are human…"): the form can be sent at once, and if the check
  isn't done yet the button waits for it; if it fails, a toast says so.
  Sending a form again sends its error toast away at once.
- A wrong password is cleared from its field, with the caret put back in it (sign in, change password, turning 2FA
  on or off), so a near-miss of the real password doesn't stay on screen a click on the eye away. The email stays.
  A wrong, expired or used-up 2FA code empties its boxes too.
- While a form waits for the server, the face watches its button, wide-eyed, then worries or nods at the answer.
- New page background: a violet glow with faint rings behind the explanation (drawn in CSS, no image to download).
  The explanation has no box of its own any more; its steps are frosted glass cards over the glow, with violet icons.
  A blue glow sits by the explanation's title, and the form's card has a faint violet glow of its own.
- New logo: rings around a point, the layers a sign-in passes through. It replaces the key (and Vite's default
  favicon) in the page, the browser tab, iOS home screens and the emails.
- Moving between the signed-out screens: the form lets go of its card, and the next one opens over it in a circle
  from where you clicked (morphico `clip`), while the face stays on top and glides to its place in the new form.
  The messages a form leaves ("Check your inbox", "Password changed", "This link no longer works") open the same
  way. Without animation for reduced motion.
- The explanation changes in step with the form: its title and subtitle slide into the seam between them (the
  title down, the subtitle up) and, after a short pause, out of it again; the steps fade out and the new ones drop
  in one after another.
- Phones: the brand heads the page, above the form, with its tagline on one line (it was under the form, at the
  top of the explanation). Every form's card is as tall as the tallest one, so the page under it no longer jumps
  when a swap ends. Under the form, the explanation's title comes before its steps, and both come in when they are
  scrolled to, not unseen while out of sight.
- Recent activity: once every event is shown, "Show less" folds the list back, keeping the button where it was on
  screen.
- Development: one workerd version for the dev server, wrangler and the tests (a pnpm override), so the tests run
  on Windows with Smart App Control, which blocked the newer build the test plugin brought in.
- Releases: production is deployed only from a version tag (`v1.2.3`), after the CI checks pass and only when this
  file has an entry for that version. Pull requests and pushes to `main` are checked but not deployed.

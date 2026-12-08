import {
  AppWindow,
  Cookie,
  Database,
  FileKey,
  Gauge,
  Hourglass,
  KeyRound,
  LockKeyhole,
  LogOut,
  Mail,
  MailCheck,
  ScanSearch,
  Send,
  Server,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  UserRound,
  UserSearch,
  UserX,
} from 'lucide-react'
import type { Flow, FlowStep, Lane } from '@/ui/FlowDiagram'

/** The signed-out screens: a form, or the message a form leaves in its place. */
export type Screen = FormScreen | MessageScreen

/** A screen with a form on the right and a flow on the left. */
type FormScreen =
  | 'sign-in'
  | 'sign-up'
  | 'forgot-password'
  | 'reset-password'
  | 'magic-link'
  // The second step of a password sign-in, by the account's 2FA method.
  | 'two-factor-app'
  | 'two-factor-email'
  | 'two-factor-backup'

/** A message, e.g. "Check your inbox", by the form it comes from: it keeps that form's flow. */
const MESSAGE_FROM = {
  'sign-up-sent': 'sign-up',
  'forgot-password-sent': 'forgot-password',
  'reset-password-done': 'reset-password',
  'reset-password-dead': 'reset-password',
  'magic-link-sent': 'magic-link',
  'magic-link-dead': 'magic-link',
} as const satisfies Record<string, FormScreen>

type MessageScreen = keyof typeof MESSAGE_FROM

/** The flow shown next to a screen. */
export function flowOf(screen: Screen): Flow {
  return FLOWS[screen in MESSAGE_FROM ? MESSAGE_FROM[screen as MessageScreen] : (screen as FormScreen)]
}

// Who takes part in a flow drawn as a sequence diagram.
const BROWSER: Lane = { label: 'Browser', icon: AppWindow }
const SERVER: Lane = { label: 'Server', icon: Server }
const DATABASE: Lane = { label: 'DB', icon: Database }
const TURNSTILE: Lane = { label: 'Turnstile', icon: ShieldCheck }
const HIBP: Lane = { label: 'HIBP', icon: ScanSearch }
const RESEND: Lane = { label: 'Resend', icon: Send }
// The authenticator app: it never talks to the server, you read its code.
const PHONE: Lane = { label: 'Phone', icon: Smartphone }

// The first two steps and the last one of every 2FA method. Better-Auth's
// sign-in makes a session as usual; with 2FA on, its after-hook deletes it
// again and keeps a pending sign-in instead, with a count of wrong codes.
const PASSWORD_CHECKED: FlowStep = {
  icon: LockKeyhole,
  title: 'Password checked',
  caption: 'Right password, but no session yet. The server waits for a second proof.',
  messages: [
    { from: BROWSER, to: SERVER, label: 'POST /sign-in/email' },
    { from: SERVER, to: SERVER, label: 'password ok' },
  ],
}
const SIGN_IN_PENDING: FlowStep = {
  icon: Hourglass,
  title: 'Sign-in on hold',
  caption: 'A signed cookie remembers who is halfway in, for 10 minutes only.',
  messages: [
    { from: SERVER, to: DATABASE, label: 'pending, 0 wrong codes' },
    { from: SERVER, to: BROWSER, label: '2FA cookie, 10 min', reply: true },
  ],
}
const SESSION_REMEMBERED: FlowStep = {
  icon: Cookie,
  title: 'Session cookie',
  caption: 'HttpOnly. "Remember this device" skips the code here for 30 days.',
  messages: [
    { from: SERVER, to: DATABASE, label: 'new session' },
    { from: SERVER, to: BROWSER, label: 'Set-Cookie', reply: true },
  ],
}

// What the server really does, step by step. Keep in sync with worker/auth.ts.
const FLOWS: Record<FormScreen, Flow> = {
  'sign-in': {
    title: 'Signing in with a password',
    subtitle: 'What happens on the server when you press Sign in.',
    lanes: [BROWSER, SERVER, DATABASE, TURNSTILE],
    // In Better-Auth's order: rate limit, then the captcha plugin, then the endpoint.
    steps: [
      {
        icon: UserRound,
        title: 'Email and password',
        caption: 'Sent to the server over HTTPS, encrypted on the way.',
        messages: [{ from: BROWSER, to: SERVER, label: 'POST /sign-in/email' }],
      },
      {
        icon: Gauge,
        title: 'Rate limit',
        caption: '5 tries a minute from one IP address, counted in the database so every server agrees.',
        messages: [{ from: SERVER, to: DATABASE, label: 'tries from IP +1' }],
      },
      {
        icon: ShieldCheck,
        title: 'Bot check',
        caption: 'Cloudflare Turnstile, usually invisible, stops password guessing by bots.',
        messages: [
          { from: SERVER, to: TURNSTILE, label: 'verify token' },
          { from: TURNSTILE, to: SERVER, label: 'human', reply: true },
        ],
      },
      {
        icon: LockKeyhole,
        title: 'Password check',
        caption: 'Compared with a PBKDF2 hash. Your password itself is never stored.',
        messages: [
          { from: SERVER, to: DATABASE, label: 'user by email' },
          { from: DATABASE, to: SERVER, label: 'hash + salt', reply: true },
          { from: SERVER, to: SERVER, label: 'PBKDF2 ×100k' },
        ],
      },
      {
        icon: KeyRound,
        title: 'Two-factor code, if turned on',
        caption: 'From your authenticator app or by email. No session until it matches.',
        messages: [{ from: SERVER, to: BROWSER, label: '2FA needed', reply: true }],
      },
      {
        icon: Cookie,
        title: 'Session cookie',
        caption: 'HttpOnly, so scripts on the page can never read it.',
        messages: [
          { from: SERVER, to: DATABASE, label: 'new session' },
          { from: SERVER, to: BROWSER, label: 'Set-Cookie', reply: true },
        ],
      },
    ],
  },
  'sign-up': {
    title: 'Creating an account',
    subtitle: 'What happens on the server when you press Create account.',
    lanes: [BROWSER, SERVER, DATABASE, TURNSTILE, HIBP, RESEND],
    // Better-Auth's order. The breach check runs inside hashing, so a taken
    // address goes through it too and takes as long to answer.
    steps: [
      {
        icon: UserRound,
        title: 'Email and password',
        caption: 'Sent to the server over HTTPS, encrypted on the way.',
        messages: [{ from: BROWSER, to: SERVER, label: 'POST /sign-up/email' }],
      },
      {
        icon: Gauge,
        title: 'Rate limit',
        caption: '3 tries a minute from one IP address, counted in the database so every server agrees.',
        messages: [{ from: SERVER, to: DATABASE, label: 'tries from IP +1' }],
      },
      {
        icon: ShieldCheck,
        title: 'Bot check',
        caption: 'Cloudflare Turnstile, usually invisible, keeps bots from mass-creating accounts.',
        messages: [
          { from: SERVER, to: TURNSTILE, label: 'verify token' },
          { from: TURNSTILE, to: SERVER, label: 'human', reply: true },
        ],
      },
      {
        icon: UserSearch,
        title: 'Already registered?',
        caption: 'Then you see the same answer, and the owner gets an email instead, so no one can probe.',
        messages: [{ from: SERVER, to: DATABASE, label: 'user by email' }],
      },
      {
        icon: ScanSearch,
        title: 'Breach check',
        caption: 'Passwords leaked in known breaches are refused. Only 5 characters of a hash leave.',
        messages: [
          { from: SERVER, to: HIBP, label: '5 chars of SHA-1' },
          { from: HIBP, to: SERVER, label: '~800 suffixes', reply: true },
        ],
      },
      {
        icon: LockKeyhole,
        title: 'Password hashed',
        caption: 'Stored as a PBKDF2 hash, never as the password itself.',
        messages: [
          { from: SERVER, to: SERVER, label: 'PBKDF2 ×100k' },
          { from: SERVER, to: DATABASE, label: 'new user + hash' },
        ],
      },
      {
        icon: MailCheck,
        title: 'Verification link',
        caption: 'Proves the inbox is yours. No session until you open it.',
        messages: [
          { from: SERVER, to: BROWSER, label: 'no session', reply: true },
          { from: SERVER, to: RESEND, label: 'link (background)' },
        ],
      },
    ],
  },
  'forgot-password': {
    title: 'Resetting a password',
    // Opening the link and saving a new password: the reset-password flow.
    subtitle: 'What happens when you ask for a reset link.',
    lanes: [BROWSER, SERVER, DATABASE, TURNSTILE, RESEND],
    steps: [
      {
        icon: Mail,
        title: 'Your email',
        caption: 'The answer is the same whether or not it has an account, so no one can probe.',
        messages: [{ from: BROWSER, to: SERVER, label: 'POST /request-password-reset' }],
      },
      {
        icon: Gauge,
        title: 'Rate limit',
        caption: '3 requests a minute from one IP address, counted in the database so every server agrees.',
        messages: [{ from: SERVER, to: DATABASE, label: 'tries from IP +1' }],
      },
      {
        icon: ShieldCheck,
        title: 'Bot check',
        caption: 'Cloudflare Turnstile keeps bots from flooding inboxes with reset emails.',
        messages: [
          { from: SERVER, to: TURNSTILE, label: 'verify token' },
          { from: TURNSTILE, to: SERVER, label: 'human', reply: true },
        ],
      },
      {
        icon: KeyRound,
        title: 'One-time link',
        caption: 'A random token, stored only as a hash. Works once, for 1 hour.',
        messages: [{ from: SERVER, to: DATABASE, label: 'SHA-256 of token' }],
      },
      {
        icon: MailCheck,
        title: 'Sent in the background',
        caption: "So how long the answer takes doesn't reveal an account either.",
        messages: [
          { from: SERVER, to: BROWSER, label: 'same answer', reply: true },
          { from: SERVER, to: RESEND, label: 'link (background)' },
        ],
      },
    ],
  },
  'reset-password': {
    title: 'Choosing a new password',
    subtitle: 'What happens on the server when you save it.',
    lanes: [BROWSER, SERVER, DATABASE, HIBP, RESEND],
    steps: [
      {
        icon: KeyRound,
        title: 'Link checked',
        caption: 'Its token is hashed and looked up. Expired or used links stop here.',
        messages: [
          { from: BROWSER, to: SERVER, label: 'POST /reset-password' },
          { from: SERVER, to: DATABASE, label: 'SHA-256 of token' },
        ],
      },
      {
        icon: ScanSearch,
        title: 'Breach check',
        caption: 'Passwords leaked in known breaches are refused. Only 5 characters of a hash leave.',
        messages: [
          { from: SERVER, to: HIBP, label: '5 chars of SHA-1' },
          { from: HIBP, to: SERVER, label: '~800 suffixes', reply: true },
        ],
      },
      {
        icon: LockKeyhole,
        title: 'Password hashed',
        caption: 'Stored as a PBKDF2 hash, and the link is used up.',
        messages: [
          { from: SERVER, to: SERVER, label: 'PBKDF2 ×100k' },
          { from: SERVER, to: DATABASE, label: 'new hash, token gone' },
        ],
      },
      {
        icon: LogOut,
        title: 'Signed out everywhere',
        caption: 'Every session ends, in case someone else knew the old password.',
        messages: [{ from: SERVER, to: DATABASE, label: 'delete all sessions' }],
      },
      {
        icon: MailCheck,
        title: 'Email that it changed',
        caption: "So you'd know at once if it wasn't you.",
        messages: [
          { from: SERVER, to: BROWSER, label: 'done, sign in', reply: true },
          { from: SERVER, to: RESEND, label: 'password changed' },
        ],
      },
    ],
  },
  'magic-link': {
    title: 'Signing in with a link',
    subtitle: 'What happens when you ask for a link, and when you open it.',
    lanes: [BROWSER, SERVER, DATABASE, TURNSTILE, RESEND],
    steps: [
      {
        icon: Mail,
        title: 'Your email',
        caption: 'Every address gets a link. No account yet? Opening it creates one.',
        messages: [{ from: BROWSER, to: SERVER, label: 'POST /sign-in/magic-link' }],
      },
      {
        icon: Gauge,
        title: 'Rate limit',
        caption: '3 links a minute from one IP address, counted in the database so every server agrees.',
        messages: [{ from: SERVER, to: DATABASE, label: 'tries from IP +1' }],
      },
      {
        icon: ShieldCheck,
        title: 'Bot check',
        caption: 'Cloudflare Turnstile keeps bots from flooding inboxes with sign-in links.',
        messages: [
          { from: SERVER, to: TURNSTILE, label: 'verify token' },
          { from: TURNSTILE, to: SERVER, label: 'human', reply: true },
        ],
      },
      {
        icon: KeyRound,
        title: 'One-time link',
        caption: 'A random token, stored only as a hash. Works once, for 5 minutes.',
        messages: [
          { from: SERVER, to: DATABASE, label: 'SHA-256 of token' },
          { from: SERVER, to: RESEND, label: 'link' },
          { from: SERVER, to: BROWSER, label: 'sent', reply: true },
        ],
      },
      {
        icon: MailCheck,
        title: 'Opened from your inbox',
        caption: 'That is the whole check: no password, and no two-factor code.',
        messages: [
          { from: BROWSER, to: SERVER, label: 'GET /magic-link/verify' },
          { from: SERVER, to: DATABASE, label: 'use up token' },
        ],
      },
      {
        // Account pre-hijacking: Better-Auth's revokeUnprovenAccountAccess.
        icon: UserX,
        title: 'Unverified account?',
        caption:
          'If someone signed up with your address without proving it, their password and sessions are deleted first.',
        messages: [{ from: SERVER, to: DATABASE, label: 'wipe unproven logins' }],
      },
      {
        icon: Cookie,
        title: 'Session cookie',
        caption: 'HttpOnly, so scripts on the page can never read it.',
        messages: [
          { from: SERVER, to: DATABASE, label: 'new session' },
          { from: SERVER, to: BROWSER, label: 'Set-Cookie', reply: true },
        ],
      },
    ],
  },
  'two-factor-app': {
    title: 'Two-factor sign-in',
    subtitle: 'What happens after the right password, before you are in.',
    lanes: [PHONE, BROWSER, SERVER, DATABASE],
    steps: [
      PASSWORD_CHECKED,
      SIGN_IN_PENDING,
      {
        icon: Smartphone,
        title: 'Code from your app',
        caption: 'Made on your phone from a shared secret and the clock. Nothing is sent to it.',
        messages: [
          { from: PHONE, to: BROWSER, label: 'you type 6 digits' },
          { from: BROWSER, to: SERVER, label: 'POST /two-factor/verify-totp' },
        ],
      },
      {
        icon: ShieldCheck,
        title: 'Code checked',
        caption: 'Against the secret, stored encrypted. 5 wrong codes end this sign-in.',
        messages: [
          { from: SERVER, to: DATABASE, label: 'TOTP secret' },
          { from: DATABASE, to: SERVER, label: 'encrypted', reply: true },
          { from: SERVER, to: SERVER, label: 'decrypt, compare' },
        ],
      },
      SESSION_REMEMBERED,
    ],
  },
  'two-factor-email': {
    title: 'Two-factor sign-in by email',
    subtitle: 'What happens after the right password, before you are in.',
    lanes: [BROWSER, SERVER, DATABASE, RESEND],
    steps: [
      PASSWORD_CHECKED,
      SIGN_IN_PENDING,
      {
        icon: MailCheck,
        title: 'Code emailed',
        caption: '6 random digits, stored only as a hash. Works for 5 minutes.',
        messages: [
          { from: BROWSER, to: SERVER, label: 'POST /two-factor/send-otp' },
          { from: SERVER, to: DATABASE, label: 'SHA-256 of code' },
          { from: SERVER, to: RESEND, label: 'code (background)' },
        ],
      },
      {
        icon: ShieldAlert,
        title: 'The weaker option',
        caption: 'Whoever can read your inbox gets the code too. An authenticator app avoids that.',
        messages: [
          { from: RESEND, to: BROWSER, label: 'you type it from the inbox' },
          { from: BROWSER, to: SERVER, label: 'POST /two-factor/verify-otp' },
          { from: SERVER, to: DATABASE, label: 'hashes match?' },
        ],
      },
      SESSION_REMEMBERED,
    ],
  },
  'two-factor-backup': {
    title: 'Signing in with a backup code',
    subtitle: 'For a lost or broken phone, after the right password.',
    lanes: [BROWSER, SERVER, DATABASE],
    steps: [
      PASSWORD_CHECKED,
      SIGN_IN_PENDING,
      {
        icon: FileKey,
        title: 'A code you saved',
        caption: 'One of 10, shown only once when you turned on two-factor authentication.',
        messages: [{ from: BROWSER, to: SERVER, label: 'POST /two-factor/verify-backup-code' }],
      },
      {
        icon: ShieldCheck,
        title: 'Code checked and used up',
        caption: 'The list is stored encrypted. Each code works once, then it is gone.',
        messages: [
          { from: SERVER, to: DATABASE, label: 'backup codes' },
          { from: DATABASE, to: SERVER, label: 'encrypted', reply: true },
          { from: SERVER, to: SERVER, label: 'decrypt, match' },
          { from: SERVER, to: DATABASE, label: 'list without it' },
        ],
      },
      SESSION_REMEMBERED,
    ],
  },
}

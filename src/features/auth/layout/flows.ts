import {
  Cookie,
  KeyRound,
  LockKeyhole,
  LogOut,
  Mail,
  MailCheck,
  ScanSearch,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import type { Flow } from './FlowDiagram'

/** The signed-out screens; each has a form on the right and a flow on the left. */
export type Screen = 'sign-in' | 'sign-up' | 'forgot-password' | 'reset-password' | 'magic-link'

// What the server really does, step by step. Keep in sync with worker/auth.ts.
export const FLOWS: Record<Screen, Flow> = {
  'sign-in': {
    title: 'Signing in with a password',
    subtitle: 'What happens on the server when you press Sign in.',
    steps: [
      {
        icon: UserRound,
        title: 'Email and password',
        caption: 'Sent to the server over HTTPS, encrypted on the way.',
      },
      {
        icon: ShieldCheck,
        title: 'Bot check',
        caption: 'Cloudflare Turnstile, usually invisible, stops password guessing by bots.',
      },
      {
        icon: LockKeyhole,
        title: 'Password check',
        caption: 'Compared with a PBKDF2 hash. Your password itself is never stored.',
      },
      {
        icon: KeyRound,
        title: 'Two-factor code, if turned on',
        caption: 'From your authenticator app or by email. No session until it matches.',
      },
      {
        icon: Cookie,
        title: 'Session cookie',
        caption: 'HttpOnly, so scripts on the page can never read it.',
      },
    ],
  },
  'sign-up': {
    title: 'Creating an account',
    subtitle: 'What happens on the server when you press Create account.',
    steps: [
      {
        icon: UserRound,
        title: 'Email and password',
        caption: 'Sent to the server over HTTPS, encrypted on the way.',
      },
      {
        icon: ShieldCheck,
        title: 'Bot check',
        caption: 'Cloudflare Turnstile, usually invisible, keeps bots from mass-creating accounts.',
      },
      {
        icon: ScanSearch,
        title: 'Breach check',
        caption: 'Passwords leaked in known breaches are refused. Only 5 characters of a hash leave.',
      },
      {
        icon: LockKeyhole,
        title: 'Password hashed',
        caption: 'Stored as a PBKDF2 hash, never as the password itself.',
      },
      {
        icon: MailCheck,
        title: 'Verification link',
        caption: 'Proves the inbox is yours. No session until you open it.',
      },
    ],
  },
  'forgot-password': {
    title: 'Resetting a password',
    subtitle: 'What happens when you ask for a reset link, and after you use it.',
    steps: [
      {
        icon: Mail,
        title: 'Your email',
        caption: 'The answer is the same whether or not it has an account, so no one can probe.',
      },
      {
        icon: ShieldCheck,
        title: 'Bot check',
        caption: 'Cloudflare Turnstile keeps bots from flooding inboxes with reset emails.',
      },
      {
        icon: KeyRound,
        title: 'One-time link',
        caption: 'A random token, stored only as a hash. Works once, for 1 hour.',
      },
      {
        icon: MailCheck,
        title: 'Sent in the background',
        caption: "So how long the answer takes doesn't reveal an account either.",
      },
      {
        icon: LogOut,
        title: 'Signed out everywhere',
        caption: 'A new password ends every session, and we email you that it changed.',
      },
    ],
  },
  'reset-password': {
    title: 'Choosing a new password',
    subtitle: 'What happens on the server when you save it.',
    steps: [
      {
        icon: KeyRound,
        title: 'Link checked',
        caption: 'Its token is hashed and looked up. Expired or used links stop here.',
      },
      {
        icon: ScanSearch,
        title: 'Breach check',
        caption: 'Passwords leaked in known breaches are refused. Only 5 characters of a hash leave.',
      },
      {
        icon: LockKeyhole,
        title: 'Password hashed',
        caption: 'Stored as a PBKDF2 hash, and the link is used up.',
      },
      {
        icon: LogOut,
        title: 'Signed out everywhere',
        caption: 'Every session ends, in case someone else knew the old password.',
      },
      {
        icon: MailCheck,
        title: 'Email that it changed',
        caption: "So you'd know at once if it wasn't you.",
      },
    ],
  },
  'magic-link': {
    title: 'Signing in with a link',
    subtitle: 'What happens when you ask for a link, and when you open it.',
    steps: [
      {
        icon: Mail,
        title: 'Your email',
        caption: 'Every address gets a link. No account yet? Opening it creates one.',
      },
      {
        icon: ShieldCheck,
        title: 'Bot check',
        caption: 'Cloudflare Turnstile keeps bots from flooding inboxes with sign-in links.',
      },
      {
        icon: KeyRound,
        title: 'One-time link',
        caption: 'A random token, stored only as a hash. Works once, for 5 minutes.',
      },
      {
        icon: MailCheck,
        title: 'Opened from your inbox',
        caption: 'That is the whole check: no password, and no two-factor code.',
      },
      {
        icon: Cookie,
        title: 'Session cookie',
        caption: 'HttpOnly, so scripts on the page can never read it.',
      },
    ],
  },
}

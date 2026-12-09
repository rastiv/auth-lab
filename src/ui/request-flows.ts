import {
  AppWindow,
  Cookie,
  Database,
  Gauge,
  KeyRound,
  LockKeyhole,
  ScanSearch,
  Send,
  Server,
  ShieldCheck,
  Smartphone,
  UserRound,
} from 'lucide-react'
import type { Flow, Lane } from './FlowDiagram'

// The flows a request's trace can replay (worker/trace.ts): shown next to
// the form and again from "Recent activity", so they live here, where both
// features can use them. Keep in sync with worker/auth.ts.

// Who takes part in a flow drawn as a sequence diagram.
export const BROWSER: Lane = { label: 'Browser', icon: AppWindow }
export const SERVER: Lane = { label: 'Server', icon: Server }
export const DATABASE: Lane = { label: 'DB', icon: Database }
export const TURNSTILE: Lane = { label: 'Turnstile', icon: ShieldCheck }
export const HIBP: Lane = { label: 'HIBP', icon: ScanSearch }
export const RESEND: Lane = { label: 'Resend', icon: Send }
// The authenticator app: it never talks to the server, you read its code.
export const PHONE: Lane = { label: 'Phone', icon: Smartphone }

// `metric` ties a step (and its arrows) to the trace: the step ran if the
// trace has it, and its arrows show the time.
export const SIGN_IN_FLOW: Flow & { lanes: Lane[] } = {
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
      metric: 'rate-limit',
      messages: [{ from: SERVER, to: DATABASE, label: 'tries from IP +1', metric: 'rate-limit' }],
    },
    {
      icon: ShieldCheck,
      title: 'Bot check',
      caption: 'Cloudflare Turnstile, usually invisible, stops password guessing by bots.',
      metric: 'turnstile',
      messages: [
        { from: SERVER, to: TURNSTILE, label: 'verify token', metric: 'turnstile' },
        { from: TURNSTILE, to: SERVER, label: 'human', reply: true },
      ],
    },
    {
      icon: LockKeyhole,
      title: 'Password check',
      caption: 'Compared with a PBKDF2 hash. Your password itself is never stored.',
      metric: 'pbkdf2',
      messages: [
        { from: SERVER, to: DATABASE, label: 'user by email', metric: 'user' },
        { from: DATABASE, to: SERVER, label: 'hash + salt', reply: true },
        { from: SERVER, to: SERVER, label: 'PBKDF2 ×100k', metric: 'pbkdf2' },
      ],
    },
    {
      icon: KeyRound,
      title: 'Two-factor code, if turned on',
      caption: 'From your authenticator app or by email. No session until it matches.',
      metric: 'two-factor',
      skipped: 'Skipped: two-factor authentication is off for this account.',
      messages: [{ from: SERVER, to: BROWSER, label: '2FA needed', reply: true }],
    },
    {
      icon: Cookie,
      title: 'Session cookie',
      caption: 'HttpOnly, so scripts on the page can never read it.',
      metric: 'session',
      messages: [
        { from: SERVER, to: DATABASE, label: 'new session', metric: 'session' },
        { from: SERVER, to: BROWSER, label: 'Set-Cookie', reply: true },
      ],
    },
  ],
}

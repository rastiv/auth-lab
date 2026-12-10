import {
  Cookie,
  Gauge,
  Hourglass,
  KeyRound,
  Link2,
  ListChecks,
  LockKeyhole,
  Repeat,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  UserSearch,
  type LucideIcon,
} from 'lucide-react'
import type { AuthEvent } from '@shared/auth-events'
import type { Metric, TraceStep } from '@shared/trace'
import { Dialog } from '@/ui/Dialog'
import dialogStyles from './Dialogs.module.css'
import styles from './TraceDialog.module.css'

const STEPS: Record<Metric, { icon: LucideIcon; title: string; detail: string }> = {
  'rate-limit': {
    icon: Gauge,
    title: 'Rate limit',
    detail: 'Tries from your IP address, in the database',
  },
  turnstile: { icon: ShieldCheck, title: 'Bot check', detail: 'Cloudflare Turnstile' },
  user: { icon: UserSearch, title: 'Account lookup', detail: 'By email, in the database' },
  pbkdf2: { icon: LockKeyhole, title: 'Password check', detail: 'PBKDF2, 100,000 rounds' },
  hibp: { icon: ShieldAlert, title: 'Breach check', detail: 'Have I Been Pwned' },
  session: { icon: Cookie, title: 'Session', detail: 'Saved in the database, cookie sent' },
  'two-factor': { icon: KeyRound, title: 'Two-factor code', detail: 'Asked for the second code' },
  token: { icon: Hourglass, title: 'One-time token', detail: 'In the database' },
  code: { icon: KeyRound, title: 'Code check', detail: 'Wrong codes are counted' },
  'provider-token': { icon: Repeat, title: 'Code exchange', detail: 'Its one-time code, swapped for a token' },
  'provider-profile': { icon: UserSearch, title: 'Profile', detail: 'Name and verified email' },
}

/** A step a flow can take: its metric, and its icon and words when they differ from STEPS. */
type FlowStep = {
  metric: Metric
  icon?: LucideIcon
  title?: string
  detail?: string
  skipped?: string
}

// Each flow lists every step its request can take, in order: those that
// didn't run show too, faint, so the table tells where the request went and
// where not. Keep in sync with what worker/trace.ts reports for each path.

const PASSWORD_SIGN_IN: FlowStep[] = [
  { metric: 'rate-limit' },
  { metric: 'turnstile' },
  { metric: 'user' },
  { metric: 'pbkdf2' },
  { metric: 'two-factor', skipped: 'Skipped: two-factor authentication is off' },
  { metric: 'session' },
]

// A taken address takes the same steps (its owner gets an email instead of a
// link), so the account itself being saved is never reported.
const PASSWORD_SIGN_UP: FlowStep[] = [
  { metric: 'rate-limit' },
  { metric: 'turnstile' },
  { metric: 'user', title: 'Address check', detail: 'Taken or not, the answer is the same' },
  { metric: 'hibp' },
  { metric: 'pbkdf2', title: 'Password hashed', detail: 'PBKDF2, 100,000 rounds, salted' },
]

// The second step of a password sign-in, by the code sent.
const CODE_CHECKS: Record<string, FlowStep> = {
  app: {
    metric: 'code',
    icon: Smartphone,
    detail: 'From your authenticator app, against its encrypted secret',
  },
  'email-code': { metric: 'code', detail: 'Against the emailed code, stored only as a hash' },
  'backup-code': {
    metric: 'code',
    icon: ListChecks,
    title: 'Backup code check',
    detail: 'Each code works once, then it is crossed off',
  },
}

function twoFactorSignIn(code: FlowStep): FlowStep[] {
  return [
    { metric: 'rate-limit' },
    { metric: 'token', title: 'Sign-in on hold', detail: 'Found by the 2FA cookie, for 10 minutes' },
    { metric: 'user', detail: 'The account on hold' },
    code,
    { metric: 'session' },
  ]
}

// Opening a magic link: a new address gets its account on the way.
const MAGIC_LINK: FlowStep[] = [
  { metric: 'rate-limit' },
  { metric: 'token', title: 'Link check', detail: 'Its token, stored only as a hash, used up' },
  { metric: 'user', detail: 'By the email it was sent to, or a new account' },
  { metric: 'session' },
]

// Back from Google or GitHub. Google's profile comes inside its signed ID
// token, so only GitHub has a profile request of its own.
const OAUTH_NAMES: Record<string, string> = { google: 'Google', github: 'GitHub' }

function oauth(provider: string): FlowStep[] {
  const name = OAUTH_NAMES[provider]
  return [
    { metric: 'rate-limit' },
    { metric: 'token', icon: Link2, title: 'State check', detail: 'Proves the sign-in began on this site' },
    {
      metric: 'provider-token',
      detail:
        provider === 'google'
          ? 'Google swaps the code for a token and a signed ID token with your profile'
          : `${name} swaps the code for a token`,
    },
    ...(provider === 'github'
      ? [{ metric: 'provider-profile' as const, detail: 'Name and verified email, from GitHub' }]
      : []),
    { metric: 'user', detail: `By your ${name} account or email, or a new account` },
    { metric: 'session' },
  ]
}

// The link in the sign-up email: signed, so it needs no lookup of its own.
const EMAIL_LINK: FlowStep[] = [
  { metric: 'rate-limit' },
  { metric: 'user', detail: 'By the email the signed link was sent to, now verified' },
  { metric: 'session' },
]

const PASSWORD_CHANGE: FlowStep[] = [
  { metric: 'rate-limit' },
  { metric: 'user', detail: 'Your account, from your session' },
  { metric: 'hibp', detail: 'The new password, against Have I Been Pwned' },
  {
    metric: 'pbkdf2',
    title: 'Password check and new hash',
    detail: 'PBKDF2 twice: your current password, then the new one',
  },
  { metric: 'session', title: 'Sessions', detail: 'Other devices signed out, this one renewed' },
]

// Every session ends: signing in again comes after.
const PASSWORD_RESET: FlowStep[] = [
  { metric: 'rate-limit' },
  { metric: 'token', title: 'Link check', detail: 'Its token, stored only as a hash, used up' },
  { metric: 'user', detail: 'The account the link was sent for' },
  { metric: 'hibp', detail: 'The new password, against Have I Been Pwned' },
  { metric: 'pbkdf2', title: 'New password hashed', detail: 'PBKDF2, 100,000 rounds, salted' },
]

// A password for an account made with Google, GitHub or a magic link.
const PASSWORD_ADDED: FlowStep[] = [
  { metric: 'user', detail: 'Your account, from your session' },
  { metric: 'hibp', detail: 'The new password, against Have I Been Pwned' },
  { metric: 'pbkdf2', title: 'Password hashed', detail: 'PBKDF2, 100,000 rounds, salted' },
]

// Turning on an authenticator app: its first code proves the setup worked.
const APP_SETUP: FlowStep[] = [
  { metric: 'rate-limit' },
  { metric: 'user', detail: 'Your account, from your session' },
  { ...CODE_CHECKS.app, detail: 'The first code from your app: two-factor turns on' },
  { metric: 'session', detail: 'A fresh one, as after a sign-in' },
]

/** The steps the request behind an event could take. */
function flowOf({ type, method, trace }: AuthEvent): FlowStep[] {
  if (type === 'account_created' && method === 'password') {
    // A password added within a minute of a magic-link sign-up also counts as
    // the sign-up; only the sign-up form goes through the rate limit.
    const signUpForm = trace?.some(({ metric }) => metric === 'rate-limit')
    return signUpForm ? PASSWORD_SIGN_UP : PASSWORD_ADDED
  }
  if (type === 'method_added' && method === 'password') return PASSWORD_ADDED
  if (type === 'password_changed') return PASSWORD_CHANGE
  if (type === 'password_reset') return PASSWORD_RESET
  if (type === 'sign_in' && method === 'email-link') return EMAIL_LINK
  if (type === 'two_factor_enabled' && method === 'app') return APP_SETUP
  if (method === 'magic-link' && (type === 'sign_in' || type === 'account_created')) return MAGIC_LINK
  if (method && OAUTH_NAMES[method]) {
    if (type === 'sign_in' || type === 'account_created' || type === 'method_added') return oauth(method)
  }
  if (type === 'two_factor_failed' && method && CODE_CHECKS[method]) {
    return twoFactorSignIn(CODE_CHECKS[method])
  }
  if (type === 'sign_in' || type === 'sign_in_failed') {
    if (method === 'password' || method === 'password+trusted-device') return PASSWORD_SIGN_IN
    const code = method?.startsWith('password+') && CODE_CHECKS[method.slice('password+'.length)]
    if (code) return twoFactorSignIn(code)
  }
  return []
}

/** Why a request failed, in a few words; nothing when it went through. */
function failureOf(event: AuthEvent): string | undefined {
  // An unknown email takes the same steps: the trace can't tell them apart either.
  if (event.type === 'sign_in_failed') return 'Stopped: wrong password or email'
  if (event.type === 'two_factor_failed') return 'Stopped: wrong code'
  return undefined
}

/** 0.4 → "<1 ms", 4.25 → "4.3 ms", 5 → "5 ms", 61.4 → "61 ms". */
function formatMs(ms: number) {
  if (ms < 1) return '<1 ms'
  return ms < 10 ? `${Number(ms.toFixed(1))} ms` : `${Math.round(ms)} ms`
}

/** Why PBKDF2 shows no time (worker/trace.ts). */
const CPU_NOTE =
  'Pure CPU work: Cloudflare Workers stop the clock while code only computes (a guard against ' +
  'timing attacks), so it can’t be timed here. Measured separately: about 15 ms of CPU per 100,000 rounds.'

type Row = FlowStep &{ ran: TraceStep | undefined; note?: string }

/** The table's rows: each step the flow can take, with what happened to it. */
function rowsOf(event: AuthEvent, trace: TraceStep[]): Row[] {
  const flow = flowOf(event)
  // Steps the flow doesn't list still show, after the rest.
  const steps: FlowStep[] = [
    ...flow,
    ...trace.filter(({ metric }) => !flow.some((step) => step.metric === metric)).map(({ metric }) => ({ metric })),
  ]
  const ranAt = (metric: Metric) => trace.find((step) => step.metric === metric)
  const lastRan = steps.findLastIndex(({ metric }) => ranAt(metric))
  return steps.map((step, index) => {
    const ran = ranAt(step.metric)
    if (ran) return { ...step, ran }
    const note = index < lastRan ? (step.skipped ?? 'Skipped') : 'Not reached'
    return { ...step, ran, note }
  })
}

/** What the server did for the request behind one event of "Recent activity". */
export function TraceDialog({
  event,
  title,
  meta,
  onClose,
}: {
  event: AuthEvent & { trace: TraceStep[] }
  /** The event in words, as its row says it. */
  title: string
  /** Where and when. */
  meta: string
  onClose: () => void
}) {
  const rows = rowsOf(event, event.trace)
  const failure = failureOf(event)

  return (
    <Dialog label={title} onClose={onClose}>
      <div className={dialogStyles.screen}>
        <header className={dialogStyles.header}>
          <h2 className={dialogStyles.heading}>{title}</h2>
          <p className={`${dialogStyles.lead} ${styles.meta}`}>{meta}</p>
        </header>

        <table className={styles.table} aria-label="What the server did, step by step">
          <thead>
            <tr>
              <th scope="col">Step</th>
              <th scope="col" className={styles.time}>
                Time
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ metric, icon: ownIcon, title: ownTitle, detail: ownDetail, ran, note }) => {
              const Icon = ownIcon ?? STEPS[metric].icon
              const stepTitle = ownTitle ?? STEPS[metric].title
              const detail = ownDetail ?? STEPS[metric].detail
              return (
                <tr key={metric} className={ran ? undefined : styles.missed}>
                  <th scope="row" className={styles.step}>
                    <Icon className={styles.icon} size={16} aria-hidden />
                    <span>
                      <span className={styles.stepTitle}>{stepTitle}</span>
                      <span className={styles.detail}>{note ?? detail}</span>
                    </span>
                  </th>
                  <td className={styles.time}>
                    {!ran ? (
                      ''
                    ) : metric === 'pbkdf2' ? (
                      // Older events still hold the 0 ms the stopped clock gave.
                      <span className={styles.hidden} title={CPU_NOTE}>
                        CPU
                      </span>
                    ) : ran.ms !== null ? (
                      formatMs(ran.ms)
                    ) : metric === 'user' ? (
                      <span
                        className={styles.hidden}
                        title="Never kept: it could tell whether an account exists"
                      >
                        hidden
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>

        {failure && <p className={styles.failure}>{failure}</p>}
      </div>
    </Dialog>
  )
}

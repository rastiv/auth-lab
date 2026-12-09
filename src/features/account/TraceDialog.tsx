import {
  Cookie,
  Gauge,
  KeyRound,
  LockKeyhole,
  ShieldAlert,
  ShieldCheck,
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
}

/** Why a step that a later one followed never ran. */
const SKIPPED: Partial<Record<Metric, string>> = {
  'two-factor': 'Skipped: two-factor authentication is off',
}

// Every step a password sign-in can take, in order: those that didn't run
// show too, faint, so the table tells where the request went and where not.
const PASSWORD_SIGN_IN: Metric[] = ['rate-limit', 'turnstile', 'user', 'pbkdf2', 'two-factor', 'session']

/** The steps the request behind an event could take. */
function possibleSteps(event: AuthEvent): Metric[] {
  if (event.method?.startsWith('password')) return PASSWORD_SIGN_IN
  return []
}

/** How the request ended, in words. */
function outcomeOf(event: AuthEvent): string | undefined {
  switch (event.type) {
    case 'sign_in':
      return 'Signed in: this browser got a new session.'
    case 'sign_in_failed':
      return 'Stopped: wrong password, so no session. An unknown email takes the same steps, so no one can tell which it was.'
  }
  return undefined
}

/** 0.4 → "<1 ms", 4.25 → "4.3 ms", 5 → "5 ms", 61.4 → "61 ms". */
function formatMs(ms: number) {
  if (ms < 1) return '<1 ms'
  return ms < 10 ? `${Number(ms.toFixed(1))} ms` : `${Math.round(ms)} ms`
}

type Row = { metric: Metric; ran: TraceStep | undefined; note?: string }

/** The table's rows: each possible step, with what happened to it. */
function rowsOf(event: AuthEvent, trace: TraceStep[]): Row[] {
  const possible = possibleSteps(event)
  // Steps the list doesn't know yet still show, after the rest.
  const metrics = [...possible, ...trace.map(({ metric }) => metric).filter((m) => !possible.includes(m))]
  const ranAt = (metric: Metric) => trace.find((step) => step.metric === metric)
  const lastRan = metrics.findLastIndex((metric) => ranAt(metric))
  return metrics.map((metric, index) => {
    const ran = ranAt(metric)
    if (ran) return { metric, ran }
    const note = index < lastRan ? (SKIPPED[metric] ?? 'Skipped') : 'Not reached'
    return { metric, ran, note }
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
  const outcome = outcomeOf(event)
  const hidden = rows.some(({ ran }) => ran?.metric === 'user')

  return (
    <Dialog label={title} onClose={onClose}>
      <div className={dialogStyles.screen}>
        <header className={dialogStyles.header}>
          <h2 className={dialogStyles.heading}>{title}</h2>
          <p className={dialogStyles.lead}>{meta}</p>
        </header>

        <table className={styles.table}>
          <caption className={styles.caption}>What the server did, step by step</caption>
          <thead>
            <tr>
              <th scope="col">Step</th>
              <th scope="col" className={styles.time}>
                Time
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ metric, ran, note }) => {
              const { icon: Icon, title: stepTitle, detail } = STEPS[metric]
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
                    ) : ran.ms !== null ? (
                      formatMs(ran.ms)
                    ) : metric === 'user' ? (
                      <span className={styles.hidden}>hidden</span>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>

        {(outcome || hidden) && (
          <div className={styles.notes}>
            {outcome && <p className={styles.outcome}>{outcome}</p>}
            {hidden && (
              <p className={styles.footnote}>
                The lookup's time is never kept: it could tell whether an account exists.
              </p>
            )}
          </div>
        )}
      </div>
    </Dialog>
  )
}

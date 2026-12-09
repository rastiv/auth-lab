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

/** A step a flow can take: its metric, and its words when they differ from STEPS. */
type FlowStep = { metric: Metric; title?: string; detail?: string; skipped?: string }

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

/** The steps the request behind an event could take. */
function flowOf({ type, method }: AuthEvent): FlowStep[] {
  if (type === 'account_created' && method === 'password') return PASSWORD_SIGN_UP
  if (type === 'sign_in' || type === 'sign_in_failed') {
    if (method === 'password' || method === 'password+trusted-device') return PASSWORD_SIGN_IN
  }
  return []
}

/** Why a request failed, in a few words; nothing when it went through. */
function failureOf(event: AuthEvent): string | undefined {
  // An unknown email takes the same steps: the trace can't tell them apart either.
  if (event.type === 'sign_in_failed') return 'Stopped: wrong password or email'
  return undefined
}

/** 0.4 → "<1 ms", 4.25 → "4.3 ms", 5 → "5 ms", 61.4 → "61 ms". */
function formatMs(ms: number) {
  if (ms < 1) return '<1 ms'
  return ms < 10 ? `${Number(ms.toFixed(1))} ms` : `${Math.round(ms)} ms`
}

type Row = FlowStep & { ran: TraceStep | undefined; note?: string }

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
            {rows.map(({ metric, title: ownTitle, detail: ownDetail, ran, note }) => {
              const { icon: Icon } = STEPS[metric]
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

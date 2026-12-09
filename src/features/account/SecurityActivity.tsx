import {
  ChevronRight,
  LogIn,
  LogOut,
  Monitor,
  Settings2,
  ShieldAlert,
  Smartphone,
  UserPlus,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import {
  METHOD_LABELS,
  type ActiveSession,
  type AuthEvent,
} from '@shared/auth-events'
import { authClient } from '@/lib/auth-client'
import { Button, LinkButton } from '@/ui/Button'
import { Alert } from '@/ui/Misc'
import styles from './Account.module.css'
import { Section } from './Section'
import { TraceDialog } from './TraceDialog'

function describeEvent({ type, method }: AuthEvent): string {
  const via = method ? (METHOD_LABELS[method] ?? method) : ''
  switch (type) {
    case 'account_created':
      return `Account created with ${via}`
    case 'sign_in':
      return `Signed in with ${via}`
    case 'sign_in_failed':
      return 'Failed sign-in: wrong password'
    case 'two_factor_failed':
      return `Failed sign-in: right password, wrong ${via}`
    case 'sign_out':
      return 'Signed out'
    case 'sessions_revoked':
      return method === 'one' ? 'Signed out another device' : 'Signed out all other devices'
    case 'password_changed':
      return 'Password changed'
    case 'password_reset':
      return 'Password set with an email link'
    case 'two_factor_enabled':
      return `Two-factor authentication turned on (${via})`
    case 'two_factor_disabled':
      return 'Two-factor authentication turned off'
    case 'method_added':
      return `Sign-in method added: ${via}`
    case 'method_removed':
      return `Sign-in method removed: ${via}`
    case 'new_device_alerts_on':
      return 'Emails about sign-ins from a new browser turned on'
    case 'new_device_alerts_off':
      return 'Emails about sign-ins from a new browser turned off'
  }
}

function eventIcon({ type }: AuthEvent) {
  switch (type) {
    case 'sign_in_failed':
    case 'two_factor_failed':
      return ShieldAlert
    case 'account_created':
      return UserPlus
    case 'sign_in':
      return LogIn
    case 'sign_out':
    case 'sessions_revoked':
      return LogOut
    default:
      return Settings2
  }
}

// The newest few; the rest (up to the 30 the server sends) on request.
const FIRST_EVENTS = 6

const relativeTime = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

function timeAgo(date: string | Date): string {
  const seconds = (new Date(date).getTime() - Date.now()) / 1000
  const units = [
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ] as const
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return relativeTime.format(Math.round(seconds / size), unit)
  }
  return 'just now'
}

/** "Was that me?": where you're signed in now, and what happened recently. */
export function SecurityActivity() {
  const [sessions, setSessions] = useState<ActiveSession[]>()
  const [events, setEvents] = useState<AuthEvent[]>()
  const [error, setError] = useState<string>()
  const [version, setVersion] = useState(0)
  const [allEvents, setAllEvents] = useState(false)
  // The event whose trace is open in a dialog.
  const [opened, setOpened] = useState<AuthEvent>()

  // Loaded together: signing a device out also adds to the activity.
  useEffect(() => {
    let ignore = false
    Promise.all([
      fetch('/api/sessions').then((response) => response.json() as Promise<ActiveSession[]>),
      fetch('/api/activity').then((response) => response.json() as Promise<AuthEvent[]>),
    ]).then(([active, activity]) => {
      if (ignore) return
      setSessions(active)
      setEvents(activity)
    })
    return () => {
      ignore = true
    }
  }, [version])

  async function revoke(id: string) {
    const response = await fetch(`/api/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' })
    setError(response.ok ? undefined : 'That device could not be signed out. Please try again.')
    setVersion((n) => n + 1)
  }

  async function revokeOthers() {
    const { error } = await authClient.revokeOtherSessions()
    setError(error?.message)
    setVersion((n) => n + 1)
  }

  const others = sessions?.filter((s) => !s.current) ?? []
  const shownEvents = allEvents ? events : events?.slice(0, FIRST_EVENTS)
  const passwordKnown = shownEvents?.some((event) => event.type === 'two_factor_failed')

  return (
    <>
      <Section
        topic="devices"
        title="Where you're signed in"
        after={
          others.length > 1 && (
            <p className={styles.more}>
              <LinkButton onClick={revokeOthers}>Sign out everywhere else</LinkButton>
            </p>
          )
        }
      >
        {!sessions ? (
          <p className={styles.note}>Loading…</p>
        ) : (
          <ul className={styles.list}>
            {sessions.map((session) => {
              const Icon = /Android|iOS/.test(session.device) ? Smartphone : Monitor
              return (
                <li key={session.id} className={`${styles.item} ${styles.row}`}>
                  <span className={styles.rowIcon}>
                    <Icon size={18} aria-hidden />
                  </span>
                  <div className={styles.rowText}>
                    <p className={styles.rowTitle}>{session.device}</p>
                    <p className={styles.rowMeta}>Signed in {timeAgo(session.createdAt)}</p>
                  </div>
                  <div className={styles.rowActions}>
                    {session.current ? (
                      <span className={styles.badge}>This device</span>
                    ) : (
                      <Button variant="secondary" size="sm" onClick={() => revoke(session.id)}>
                        Sign out
                      </Button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {error && (
          <div className={styles.message}>
            <Alert tone="error">{error}</Alert>
          </div>
        )}
      </Section>

      <Section
        topic="activity"
        title="Recent activity"
        after={
          events &&
          events.length > FIRST_EVENTS && (
            <p className={styles.more}>
              {allEvents ? (
                <LinkButton
                  onClick={(event) => {
                    // The list shrinks above the button: keep the button where
                    // it was on screen, under the pointer, not far down the
                    // page (the page scrolls up with it).
                    const button = event.currentTarget
                    const before = button.getBoundingClientRect().top
                    flushSync(() => setAllEvents(false))
                    window.scrollBy(0, button.getBoundingClientRect().top - before)
                  }}
                >
                  Show less
                </LinkButton>
              ) : (
                <LinkButton onClick={() => setAllEvents(true)}>Show all {events.length}</LinkButton>
              )}
            </p>
          )
        }
      >
        {/* Once, not under every such row. */}
        {passwordKnown && (
          <div className={styles.message}>
            <Alert tone="error">
              Someone entered your password but not the second code. If it wasn't you, change
              your password.
            </Alert>
          </div>
        )}
        {!shownEvents ? (
          <p className={styles.note}>Loading…</p>
        ) : shownEvents.length === 0 ? (
          <p className={styles.note}>Nothing yet.</p>
        ) : (
          <ul className={styles.list}>
            {shownEvents.map((event) => {
              const place = [event.city, event.country].filter(Boolean).join(', ')
              // The network (e.g. the ISP) only on hover: one short line per row.
              const where = [event.device, place].filter(Boolean).join(' · ')
              const failed = event.type === 'sign_in_failed' || event.type === 'two_factor_failed'
              const Icon = eventIcon(event)
              // Spans, not paragraphs: a row with a trace is a button.
              const content = (
                <>
                  <span className={`${styles.rowIcon} ${failed ? styles.danger : ''}`}>
                    <Icon size={18} aria-hidden />
                  </span>
                  <span className={styles.rowText}>
                    <span className={`${styles.rowTitle} ${failed ? styles.danger : ''}`}>
                      {describeEvent(event)}
                    </span>
                    <span className={styles.rowMeta} title={event.network ?? undefined}>
                      {where && `${where} · `}
                      <time
                        dateTime={event.createdAt}
                        title={new Date(event.createdAt).toLocaleString()}
                      >
                        {timeAgo(event.createdAt)}
                      </time>
                    </span>
                  </span>
                </>
              )
              return (
                <li key={event.id} className={styles.item}>
                  {event.trace ? (
                    <button
                      type="button"
                      className={`${styles.row} ${styles.rowButton}`}
                      aria-haspopup="dialog"
                      onClick={() => setOpened(event)}
                    >
                      {content}
                      <span className={styles.rowHint}>
                        {/* Read out with the row: what pressing it shows. */}
                        <span className={styles.hiddenText}>What the server did</span>
                        <ChevronRight size={16} aria-hidden />
                      </span>
                    </button>
                  ) : (
                    <div className={styles.row}>{content}</div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Section>

      {opened?.trace && (
        <TraceDialog
          event={{ ...opened, trace: opened.trace }}
          title={describeEvent(opened)}
          meta={[
            opened.device,
            [opened.city, opened.country].filter(Boolean).join(', '),
            new Date(opened.createdAt).toLocaleString(),
          ]
            .filter(Boolean)
            .join(' · ')}
          onClose={() => setOpened(undefined)}
        />
      )}
    </>
  )
}

import { CircleAlert } from 'lucide-react'
import { useState, type AnimationEvent, type CSSProperties, type Ref } from 'react'
import styles from './Toast.module.css'

/**
 * How long a toast stays, while the mouse isn't on it. Messages are one short
 * line, and hovering pauses the time for a slow reader, so this needn't be long.
 */
const VISIBLE_MS = 6000

/**
 * An error bubble that drops down from what its parent wraps (e.g. the submit
 * button), with a tip pointing up at it, and goes away by itself. It floats
 * over the content, so nothing under it moves. A line along its bottom shows
 * the time left; it is the timer itself (a CSS animation), so hovering pauses
 * both and a slow reader isn't cut off. Remount it (a new `key`) to show a
 * new message.
 */
export function Toast({
  message,
  dismissed = false,
  onHidden,
  ref,
}: {
  message: string
  /** Leave now, before the time is up (e.g. the form was sent again). */
  dismissed?: boolean
  /** After it has slid away. */
  onHidden: () => void
  ref?: Ref<HTMLDivElement>
}) {
  const [timeUp, setTimeUp] = useState(false)
  const leaving = timeUp || dismissed

  // The time line's end also bubbles here; only the toast's own exit counts.
  function handleAnimationEnd(event: AnimationEvent<HTMLDivElement>) {
    if (leaving && event.target === event.currentTarget) onHidden()
  }

  return (
    <div
      ref={ref}
      role="alert"
      className={`${styles.toast} ${leaving ? styles.leaving : ''}`}
      style={{ '--toast-duration': `${VISIBLE_MS}ms` } as CSSProperties}
      onAnimationEnd={handleAnimationEnd}
    >
      <CircleAlert size={16} aria-hidden className={styles.icon} />
      <p>{message}</p>
      {/* Clipped to the toast's rounded corners, so the line hugs its bottom edge. */}
      <span className={styles.timeTrack} aria-hidden>
        <span className={styles.timeLeft} onAnimationEnd={() => setTimeUp(true)} />
      </span>
    </div>
  )
}

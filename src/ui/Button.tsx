import { useState, type ButtonHTMLAttributes } from 'react'
import styles from './Button.module.css'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary'
  /** sm: for actions inside a list row, next to text. */
  size?: 'md' | 'sm'
  fullWidth?: boolean
  /**
   * Waiting for the server. Unlike `disabled`, the button keeps its colour and
   * its focus (a disabled button drops focus to the page, and a screen reader
   * loses its place); clicks and Enter in the form are ignored until it ends.
   */
  busy?: boolean
}

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  busy = false,
  className,
  type = 'button',
  onClick,
  children,
  ...props
}: ButtonProps) {
  // A new text label rolls in from below. Not on the first render, or every
  // button would animate as its screen appears.
  const label = typeof children === 'string' ? children : undefined
  const [shownLabel, setShownLabel] = useState(label)
  const [changes, setChanges] = useState(0)
  if (label !== shownLabel) {
    setShownLabel(label)
    setChanges((n) => n + 1)
  }

  const classes = [
    styles.button,
    styles[variant],
    size === 'sm' && styles.small,
    fullWidth && styles.fullWidth,
    busy && styles.busy,
    className,
  ]
  return (
    <button
      type={type}
      className={classes.filter(Boolean).join(' ')}
      aria-busy={busy || undefined}
      aria-disabled={busy || undefined}
      onClick={(event) => {
        // Cancelling the click also cancels the form submit, including the
        // one Enter in a field triggers (it clicks the submit button).
        if (busy) return event.preventDefault()
        onClick?.(event)
      }}
      {...props}
    >
      <span key={changes} className={[styles.content, changes > 0 && styles.roll].filter(Boolean).join(' ')}>
        {busy && <span className={styles.spinner} aria-hidden />}
        {children}
      </span>
    </button>
  )
}

/** A button styled as a link, for actions like "Forgot password?". */
export function LinkButton({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={[styles.link, className].filter(Boolean).join(' ')}
      {...props}
    />
  )
}

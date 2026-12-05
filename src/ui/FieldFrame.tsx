import { useState, type ReactNode } from 'react'
import type { TextFieldProps } from './TextField'
import styles from './TextField.module.css'

/**
 * What every field has around its control: the label (with an optional action
 * next to it) and, under it, one fixed slot for an error or a hint.
 */
export function FieldFrame({
  label,
  labelAction,
  error,
  hint,
  hintOk,
  inputId,
  field,
  children,
}: Pick<TextFieldProps, 'label' | 'labelAction' | 'error' | 'hint' | 'hintOk'> & {
  inputId: string
  /** The field's name: tells a form which field (input or its button) has the focus. */
  field?: string
  children: ReactNode
}) {
  // Keep the last message while it fades out, so the text doesn't vanish
  // before the animation ends.
  const [lastError, setLastError] = useState(error)
  if (error && error !== lastError) setLastError(error)

  return (
    <div className={styles.field}>
      <div className={styles.labelRow}>
        <label htmlFor={inputId} className={styles.label}>
          {label}
        </label>
        {labelAction && <span className={styles.labelAction}>{labelAction}</span>}
      </div>
      <div className={styles.control} data-field={field}>
        {children}
      </div>
      {/* Error and hint share one slot. Only the error is announced as it
          appears: a hint that counts along would be read out on every key. */}
      <div className={styles.messages}>
        {hint && (
          <p
            id={`${inputId}-hint`}
            className={[styles.message, styles.hint, hintOk && styles.hintOk, !error && styles.shown]
              .filter(Boolean)
              .join(' ')}
          >
            {hint}
          </p>
        )}
        <p
          id={`${inputId}-error`}
          className={`${styles.message} ${styles.error} ${error ? styles.shown : ''}`}
          aria-live="polite"
        >
          {error ? error : lastError}
        </p>
      </div>
    </div>
  )
}

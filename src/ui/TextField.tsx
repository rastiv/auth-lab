import { iconsEye } from 'morphico/sets/eye'
import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { MorphIcon } from './MorphIcon'
import styles from './TextField.module.css'

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  /** Shown under the field; the form validates itself (noValidate). */
  error?: string
  /** Next to the label, e.g. a "Forgot password?" link. */
  labelAction?: ReactNode
  /** Help in the error's place while there is no error, e.g. "8 more to go." */
  hint?: string
  /** The hint says the value is fine now (shown in green). */
  hintOk?: boolean
}

export function TextField(props: TextFieldProps) {
  return <Field {...props} />
}

/** A password input with a show/hide button, so typos can be checked. */
export function PasswordField({
  onVisibleChange,
  ...props
}: Omit<TextFieldProps, 'type'> & { onVisibleChange?: (visible: boolean) => void }) {
  const [visible, setVisible] = useState(false)

  function toggle() {
    setVisible(!visible)
    onVisibleChange?.(!visible)
  }

  return (
    <Field
      {...props}
      type={visible ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          className={styles.toggle}
          // A click keeps the focus (and the caret) in the field.
          onPointerDown={(event) => event.preventDefault()}
          onClick={toggle}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
        >
          <MorphIcon set={iconsEye} state={visible ? 'hidden' : 'visible'} />
        </button>
      }
    />
  )
}

function Field({
  label,
  error,
  labelAction,
  hint,
  hintOk,
  id,
  className,
  trailing,
  ...props
}: TextFieldProps & { trailing?: ReactNode }) {
  const fallbackId = useId()
  const inputId = id ?? fallbackId
  const errorId = `${inputId}-error`
  const hintId = `${inputId}-hint`
  const describedBy = [error && errorId, hint && hintId].filter(Boolean).join(' ')
  // Keep the last message while it fades out, so the text doesn't vanish
  // before the animation ends.
  const [lastError, setLastError] = useState(error)
  if (error && error !== lastError) setLastError(error)

  const inputClasses = [styles.input, trailing && styles.withTrailing, error && styles.invalid, className]
  return (
    <div className={styles.field}>
      <div className={styles.labelRow}>
        <label htmlFor={inputId} className={styles.label}>
          {label}
        </label>
        {labelAction && <span className={styles.labelAction}>{labelAction}</span>}
      </div>
      {/* data-field tells a form which field (input or its button) has the focus. */}
      <div className={styles.control} data-field={props.name}>
        <input
          id={inputId}
          className={inputClasses.filter(Boolean).join(' ')}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          {...props}
        />
        {trailing}
      </div>
      {/* Error and hint share one slot. Only the error is announced as it
          appears: a hint that counts along would be read out on every key. */}
      <div className={styles.messages}>
        {hint && (
          <p
            id={hintId}
            className={[styles.message, styles.hint, hintOk && styles.hintOk, !error && styles.shown]
              .filter(Boolean)
              .join(' ')}
          >
            {hint}
          </p>
        )}
        <p
          id={errorId}
          className={`${styles.message} ${styles.error} ${error ? styles.shown : ''}`}
          aria-live="polite"
        >
          {error ? error : lastError}
        </p>
      </div>
    </div>
  )
}

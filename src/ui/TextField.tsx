import { iconsEye } from 'morphico/sets/eye'
import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { MorphIcon } from './MorphIcon'
import { describedBy } from './field-ids'
import { FieldFrame } from './FieldFrame'
import styles from './TextField.module.css'

export type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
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
  const inputClasses = [styles.input, trailing && styles.withTrailing, error && styles.invalid, className]
  return (
    <FieldFrame {...{ label, labelAction, error, hint, hintOk, inputId }} field={props.name}>
      <input
        id={inputId}
        className={inputClasses.filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(inputId, error, hint)}
        {...props}
      />
      {trailing}
    </FieldFrame>
  )
}

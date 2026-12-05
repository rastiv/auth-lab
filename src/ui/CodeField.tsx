import {
  useId,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type InputHTMLAttributes,
  type SyntheticEvent,
} from 'react'
import styles from './CodeField.module.css'
import { describedBy } from './field-ids'
import { FieldFrame } from './FieldFrame'

// Mask characters that take one typed character each; any other character in
// a mask is a separator, e.g. "-" in "*****-*****".
const SLOTS = new Map([
  ['9', /[0-9]/], // a digit
  ['A', /[a-zA-Z]/], // a letter, either case
  ['*', /[a-zA-Z0-9]/], // either
])

/**
 * Fits typed or pasted text to a mask: characters that don't fit their slot
 * are skipped (so "123 456" and "ABCDE-FGHIJ" both work), separators are put
 * in where the next character needs them, and the case is kept.
 */
function applyMask(mask: string, text: string) {
  let result = ''
  let separators = ''
  let position = 0
  for (const maskChar of mask) {
    const rule = SLOTS.get(maskChar)
    if (!rule) {
      separators += maskChar
      continue
    }
    while (position < text.length && !rule.test(text[position])) position++
    if (position === text.length) break
    result += separators + text[position]
    separators = ''
    position++
  }
  return result
}

type CodeFieldProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'defaultValue' | 'maxLength' | 'placeholder'
> & {
  label: string
  /** One box per 9 (digit), A (letter) or * (either); other characters are read-only separators. */
  mask: string
  /** Shown under the boxes, like a TextField's error. */
  error?: string
  /** After each change: how many boxes are filled, out of how many. */
  onFill?: (filled: number, total: number) => void
}

/**
 * A one-time code as a row of boxes, one per character. Under the boxes is a
 * single real input (transparent, on top of them), so pasting, the phone's
 * "fill in the code" suggestion and screen readers work as with any field.
 * The form gets the value with its separators, e.g. "ab3de-f9h2k".
 */
export function CodeField({
  label,
  mask,
  error,
  id,
  onFill,
  onChange,
  onFocus,
  onBlur,
  ...props
}: CodeFieldProps) {
  const fallbackId = useId()
  const inputId = id ?? fallbackId
  const [value, setValue] = useState('')
  const [focused, setFocused] = useState(false)
  const maskChars = [...mask]
  // Where in the mask the boxes are. The value lines up with the mask, so
  // value[position] is what a box shows.
  const slotPositions = maskChars.flatMap((maskChar, position) =>
    SLOTS.has(maskChar) ? [position] : [],
  )
  const filledCount = (text: string) =>
    slotPositions.filter((position) => position < text.length).length
  const onlyDigits = maskChars.every((maskChar) => !SLOTS.has(maskChar) || maskChar === '9')
  // The box the next character goes into (the last one once all are filled).
  const active = focused
    ? slotPositions[Math.min(filledCount(value), slotPositions.length - 1)]
    : null

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const masked = applyMask(mask, event.target.value)
    // Set before the event reaches the form, so its own checks see the result.
    event.target.value = masked
    setValue(masked)
    onChange?.(event)
    onFill?.(filledCount(masked), slotPositions.length)
  }

  // Typing and deleting happen at the end only: the boxes show no caret
  // anywhere else.
  function caretToEnd(event: SyntheticEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const end = input.value.length
    if (input.selectionStart !== end || input.selectionEnd !== end) {
      input.setSelectionRange(end, end)
    }
  }

  const classes = [styles.code, error && styles.invalid]
  return (
    <FieldFrame {...{ label, error, inputId }} field={props.name}>
      <div className={classes.filter(Boolean).join(' ')}>
        {/* One row: a box per character, separators as faded read-only boxes. */}
        <div className={styles.cells} aria-hidden="true">
          {maskChars.map((maskChar, position) =>
            SLOTS.has(maskChar) ? (
              <span
                key={position}
                className={`${styles.cell} ${position === active ? styles.active : ''}`}
              >
                {value[position] ?? (position === active && <span className={styles.caret} />)}
              </span>
            ) : (
              <span key={position} className={`${styles.cell} ${styles.separator}`}>
                {maskChar}
              </span>
            ),
          )}
        </div>
        <input
          id={inputId}
          className={styles.input}
          // No maxLength: it would cut a paste like "123 456" before the mask
          // drops the space. The mask limits the length itself.
          value={value}
          inputMode={onlyDigits ? 'numeric' : 'text'}
          autoComplete="one-time-code"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(inputId, error)}
          onChange={handleChange}
          onSelect={caretToEnd}
          onFocus={(event: FocusEvent<HTMLInputElement>) => {
            setFocused(true)
            onFocus?.(event)
          }}
          onBlur={(event: FocusEvent<HTMLInputElement>) => {
            setFocused(false)
            onBlur?.(event)
          }}
          {...props}
        />
      </div>
    </FieldFrame>
  )
}

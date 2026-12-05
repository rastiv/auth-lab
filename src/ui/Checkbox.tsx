import { Check } from 'lucide-react'
import type { InputHTMLAttributes, ReactNode } from 'react'
import styles from './Checkbox.module.css'

/**
 * A native checkbox (keyboard, forms and screen readers work as usual) drawn
 * as our own box: the input stays in place, invisible, on top of it.
 */
export function Checkbox({
  label,
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: ReactNode }) {
  return (
    <label className={[styles.checkbox, className].filter(Boolean).join(' ')}>
      <span className={styles.control}>
        <input type="checkbox" className={styles.input} {...props} />
        <span className={styles.box} aria-hidden="true">
          <Check size={12} strokeWidth={3} />
        </span>
      </span>
      <span>{label}</span>
    </label>
  )
}

import type { InputHTMLAttributes, ReactNode } from 'react'
import styles from './Switch.module.css'

/**
 * An on/off setting that takes effect at once (or opens its confirmation).
 * A native checkbox with role="switch": screen readers say "on"/"off".
 */
export function Switch({
  label,
  description,
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'role'> & {
  label: ReactNode
  description?: ReactNode
}) {
  return (
    <label
      className={[styles.switch, props.disabled && styles.disabled, className]
        .filter(Boolean)
        .join(' ')}
    >
      <span className={styles.text}>
        <span className={styles.label}>{label}</span>
        {description && <span className={styles.description}>{description}</span>}
      </span>
      <span className={styles.control}>
        <input type="checkbox" role="switch" className={styles.input} {...props} />
        <span className={styles.track} aria-hidden="true" />
      </span>
    </label>
  )
}

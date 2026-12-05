import type { ButtonHTMLAttributes } from 'react'
import styles from './Button.module.css'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary'
  /** sm: for actions inside a list row, next to text. */
  size?: 'md' | 'sm'
  fullWidth?: boolean
}

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  const classes = [
    styles.button,
    styles[variant],
    size === 'sm' && styles.small,
    fullWidth && styles.fullWidth,
    className,
  ]
  return <button type={type} className={classes.filter(Boolean).join(' ')} {...props} />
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

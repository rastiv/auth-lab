import { KeyRound } from 'lucide-react'
import type { ReactNode } from 'react'
import styles from './Misc.module.css'

export function Divider({ children }: { children: ReactNode }) {
  return <div className={styles.divider}>{children}</div>
}

/** An error (announced by screen readers right away) or a success message. */
export function Alert({ tone, children }: { tone: 'error' | 'success'; children: ReactNode }) {
  return (
    <p role={tone === 'error' ? 'alert' : 'status'} className={`${styles.alert} ${styles[tone]}`}>
      {children}
    </p>
  )
}

export function Logo({ size = 'md' }: { size?: 'sm' | 'md' }) {
  return (
    <div className={`${styles.logo} ${size === 'sm' ? styles.logoSmall : ''}`}>
      <KeyRound size={size === 'sm' ? 18 : 22} aria-hidden="true" />
    </div>
  )
}

/** The logo with the name and what the site is, at the top of the explainer. */
export function Brand({ className }: { className?: string }) {
  return (
    <div className={[styles.brand, className].filter(Boolean).join(' ')}>
      <Logo size="sm" />
      <div>
        <p className={styles.brandName}>
          auth<span className={styles.brandAccent}>-lab</span>
        </p>
        <p className={styles.brandTagline}>Modern authentication, explained step by step.</p>
      </div>
    </div>
  )
}

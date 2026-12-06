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

/**
 * The auth-lab mark: rings around a point, the layers a sign-in passes
 * through (and the rings behind the explanation). Also public/favicon.svg.
 */
export function Logo({ size = 'md' }: { size?: 'sm' | 'md' }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={`${styles.logo} ${size === 'sm' ? styles.logoSmall : ''}`}
      aria-hidden="true"
    >
      {/* A fixed id: every copy of the logo defines the same gradient. */}
      <defs>
        <linearGradient id="logo-tile" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7c3aed" />
          <stop offset="1" stopColor="#3b82f6" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#logo-tile)" />
      <g fill="none" stroke="#fff" strokeLinecap="round" strokeWidth="2">
        <path d="M8.2 21.5A9 9 0 1 1 24.6 19" strokeOpacity=".45" />
        <path d="M11.4 19.4A5.3 5.3 0 1 1 21.2 17.4" strokeOpacity=".75" />
      </g>
      <circle cx="16" cy="16" r="1.7" fill="#fff" />
    </svg>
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

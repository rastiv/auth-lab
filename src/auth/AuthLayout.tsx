import type { ReactNode } from 'react'
import { Brand } from '../ui/Misc'
import { ThemeToggle } from '../ui/ThemeToggle'
import styles from './AuthLayout.module.css'
import { FlowDiagram, type Flow } from './FlowDiagram'

/** Left: what happens under the hood. Right: the form that does it. */
export function AuthLayout({ flow, children }: { flow: Flow; children: ReactNode }) {
  return (
    <div className={styles.page}>
      <aside className={`${styles.panel} ${styles.explainer}`} aria-label="How it works">
        <Brand />
        <FlowDiagram steps={flow.steps} />
        <div className={styles.explainerText}>
          <h2 className={styles.explainerTitle}>{flow.title}</h2>
          <p className={styles.explainerSubtitle}>{flow.subtitle}</p>
        </div>
      </aside>
      <main className={`${styles.panel} ${styles.form}`}>
        <div className={styles.toolbar}>
          <ThemeToggle />
        </div>
        <div className={styles.formBody}>{children}</div>
        <footer className={styles.footer}>
          <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a>
        </footer>
      </main>
    </div>
  )
}

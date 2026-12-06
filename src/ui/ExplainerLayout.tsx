import type { ReactNode } from 'react'
import { EXPLAINER_ID } from './explainer-id'
import styles from './ExplainerLayout.module.css'
import { FlowDiagram, type Flow } from './FlowDiagram'
import { Brand } from './Misc'
import { ThemeToggle } from './ThemeToggle'

/**
 * Left: what happens under the hood. Right: the form (or page) that does it.
 * The form comes in a <FormCard> (or several lying on each other while one
 * replaces another, see ClipSwap); the theme toggle and the footer lie over
 * it. `wide` is for a page rather than one form: one card, wider, from the
 * top down, and the explanation stays in view while the page scrolls. A
 * `header` shares its row with the theme toggle.
 */
export function ExplainerLayout({
  flow,
  wide = false,
  header,
  children,
}: {
  flow: Flow
  wide?: boolean
  header?: ReactNode
  children: ReactNode
}) {
  return (
    <div className={styles.page}>
      <aside
        id={EXPLAINER_ID}
        className={`${styles.panel} ${styles.explainer}`}
        aria-label="How it works"
      >
        <Brand />
        {/* Keyed: a new explanation fades in instead of changing in place. */}
        <div key={flow.title} className={styles.flow}>
          <FlowDiagram steps={flow.steps} />
          <div className={styles.explainerText}>
            <h2 className={styles.explainerTitle}>{flow.title}</h2>
            <p className={styles.explainerSubtitle}>{flow.subtitle}</p>
          </div>
        </div>
      </aside>
      <main
        className={`${styles.panel} ${wide ? `${styles.surface} ${styles.wide}` : styles.frame}`}
      >
        {header ? (
          <div className={styles.topBar}>
            <div className={styles.topBarContent}>{header}</div>
            <ThemeToggle />
          </div>
        ) : (
          <div className={styles.toolbar}>
            <ThemeToggle />
          </div>
        )}
        {wide ? <div className={styles.formBody}>{children}</div> : children}
        <footer className={styles.footer}>
          <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a>
        </footer>
      </main>
    </div>
  )
}

/** The form's card: its background, and the form in the middle of it. */
export function FormCard({
  faded = false,
  children,
}: {
  /** Without its background (it fades out), e.g. while the next card opens over it. */
  faded?: boolean
  children: ReactNode
}) {
  return (
    <div className={`${styles.surface} ${styles.card} ${faded ? styles.faded : ''}`}>
      <div className={styles.formBody}>{children}</div>
    </div>
  )
}

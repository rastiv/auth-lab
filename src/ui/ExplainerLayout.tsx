import type { ReactNode } from 'react'
import { EXPLAINER_ID } from './explainer-id'
import styles from './ExplainerLayout.module.css'
import { ExplainerTitle } from './ExplainerTitle'
import { FlowDiagram, type Flow } from './FlowDiagram'
import { SequenceDiagram } from './SequenceDiagram'
import { Brand } from './Misc'
import { ThemeToggle } from './ThemeToggle'
import { useOutThenIn } from './useOutThenIn'
import { useWaitForView } from './useWaitForView'

/** The old steps fading out (as `.leaving` in the CSS), and the empty moment after. */
const STEPS_OUT_MS = 300
const STEPS_PAUSE_MS = 200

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
  // The old steps fade out, and after a pause the new ones come in.
  const steps = useOutThenIn(flow, flow.title, STEPS_OUT_MS + STEPS_PAUSE_MS)
  const { lanes, steps: shownSteps } = steps.shown
  // Out of sight (under the form on a phone), they wait to come in until they're scrolled to.
  const { watch: watchSteps, waiting: stepsWaiting } = useWaitForView<HTMLDivElement>(steps.shownKey)

  return (
    <div className={styles.page}>
      {/* One column (a phone): the brand heads the page, above the form, and
          the explanation goes under the form without it. */}
      <Brand className={styles.pageBrand} />
      <aside
        id={EXPLAINER_ID}
        className={`${styles.panel} ${styles.explainer}`}
        aria-label="How it works"
      >
        <Brand className={styles.explainerBrand} />
        <div className={styles.flow}>
          <div ref={watchSteps} className={styles.steps}>
            {/* Keyed: the next steps are new ones, so they come in (and a
                sequence diagram plays from its start). */}
            <div
              key={steps.shownKey}
              className={`${styles.stepSet} ${steps.leaving ? styles.leaving : ''}`}
            >
              {lanes ? (
                <SequenceDiagram flow={{ ...steps.shown, lanes }} waiting={stepsWaiting} />
              ) : (
                <FlowDiagram steps={shownSteps} waiting={stepsWaiting} />
              )}
            </div>
          </div>
          <ExplainerTitle
            title={flow.title}
            subtitle={flow.subtitle}
            className={styles.explainerTitle}
          />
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

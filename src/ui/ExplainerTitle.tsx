import styles from './ExplainerTitle.module.css'
import { useOutThenIn } from './useOutThenIn'

/** How long the old text takes to go (and the new one to come): as in the CSS. */
const OUT_MS = 400
/** The empty moment between them. */
const PAUSE_MS = 200

/**
 * The explanation's title and subtitle. When they change, both slide away
 * into the seam between them (the title down, the subtitle up), and after a
 * pause the new ones come out of it.
 */
export function ExplainerTitle({ title, subtitle }: { title: string; subtitle: string }) {
  const { shown, leaving } = useOutThenIn({ title, subtitle }, `${title}\n${subtitle}`, OUT_MS + PAUSE_MS)

  return (
    <div className={`${styles.text} ${leaving ? styles.hidden : ''}`}>
      <h2 className={styles.title}>
        <span className={styles.line}>{shown.title}</span>
      </h2>
      <p className={styles.subtitle}>
        <span className={styles.line}>{shown.subtitle}</span>
      </p>
    </div>
  )
}

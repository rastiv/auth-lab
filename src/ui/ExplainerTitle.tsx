import styles from './ExplainerTitle.module.css'
import { useOutThenIn } from './useOutThenIn'
import { useWaitForView } from './useWaitForView'

/** How long the old text takes to go (and the new one to come): as in the CSS. */
const OUT_MS = 400
/** The empty moment between them. */
const PAUSE_MS = 200

/**
 * The explanation's title and subtitle. When they change, both slide away
 * into the seam between them (the title down, the subtitle up), and after a
 * pause the new ones come out of it: once they're on screen.
 */
export function ExplainerTitle({
  title,
  subtitle,
  className = '',
}: {
  title: string
  subtitle: string
  className?: string
}) {
  const key = `${title}\n${subtitle}`
  const { shown, leaving } = useOutThenIn({ title, subtitle }, key, OUT_MS + PAUSE_MS)
  const { watch, waiting } = useWaitForView<HTMLDivElement>(key)

  return (
    <div
      ref={watch}
      className={`${styles.text} ${leaving || waiting ? styles.hidden : ''} ${className}`}
    >
      <h2 className={styles.title}>
        <span className={styles.line}>{shown.title}</span>
      </h2>
      <p className={styles.subtitle}>
        <span className={styles.line}>{shown.subtitle}</span>
      </p>
    </div>
  )
}

import { Info } from 'lucide-react'
import { useContext, useId, type ReactNode } from 'react'
import styles from './Account.module.css'
import { ActiveCard } from './active-card'
import type { Topic } from './flows'

/**
 * A part of the account page: a heading, then one box with its rows. "How it
 * works" shows what happens under the hood in the explainer panel (left, or
 * below on narrow screens).
 */
export function Section({
  topic,
  title,
  children,
  after,
}: {
  topic: Topic
  title: string
  children: ReactNode
  /** Under the box, e.g. "Show all". */
  after?: ReactNode
}) {
  const titleId = useId()
  const { card, explain } = useContext(ActiveCard)
  const active = card === topic
  return (
    <section className={styles.section} data-topic={topic} aria-labelledby={titleId}>
      <div className={styles.sectionHeader}>
        <h2 id={titleId} className={styles.sectionTitle}>
          {title}
        </h2>
        <button
          type="button"
          className={styles.howItWorks}
          aria-pressed={active}
          aria-describedby={titleId}
          onClick={() => explain(topic)}
        >
          <Info size={14} aria-hidden />
          How it works
        </button>
      </div>
      <div className={`${styles.box} ${active ? styles.activeBox : ''}`}>{children}</div>
      {after}
    </section>
  )
}

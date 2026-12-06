import type { ComponentType } from 'react'
import styles from './FlowDiagram.module.css'

export type FlowStep = {
  icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>
  title: string
  caption: string
}

/** The explanation shown next to a form. */
export type Flow = {
  title: string
  subtitle: string
  steps: FlowStep[]
}

/** The steps come in one after another, the last one this long after the first begins. */
const STAGGER_MS = 200

export function FlowDiagram({
  steps,
  waiting = false,
}: {
  steps: FlowStep[]
  /** Hold the steps out of sight, ready to come in (e.g. until scrolled to). */
  waiting?: boolean
}) {
  const gap = steps.length > 1 ? STAGGER_MS / (steps.length - 1) : 0
  return (
    <ol className={`${styles.steps} ${waiting ? styles.waiting : ''}`}>
      {steps.map(({ icon: Icon, title, caption }, index) => (
        <li key={title} className={styles.step} style={{ animationDelay: `${index * gap}ms` }}>
          <span className={styles.icon}>
            <Icon size={18} aria-hidden />
          </span>
          <span className={styles.text}>
            <span className={styles.title}>{title}</span>
            <span className={styles.caption}>{caption}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}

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

export function FlowDiagram({ steps }: { steps: FlowStep[] }) {
  return (
    <ol className={styles.steps}>
      {steps.map(({ icon: Icon, title, caption }) => (
        <li key={title} className={styles.step}>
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

import type { ComponentType } from 'react'
import type { Metric } from '@shared/trace'
import styles from './FlowDiagram.module.css'

type Icon = ComponentType<{ size?: number; 'aria-hidden'?: boolean }>

/** A party in a sequence diagram (the browser, the server, …): one column. */
export type Lane = {
  label: string
  icon: Icon
}

/**
 * One arrow in a sequence diagram: a request, or a `reply` to one (dashed).
 * From a lane to itself: work done there (e.g. hashing), shown on its line.
 */
export type Message = {
  from: Lane
  to: Lane
  label: string
  reply?: boolean
  /** In a live run, the step of the trace this arrow stands for: it shows that step's time. */
  metric?: Metric
}

export type FlowStep = {
  icon: Icon
  title: string
  caption: string
  /** What travels between the lanes in this step (with `Flow.lanes`). */
  messages?: Message[]
  /**
   * In a live run, the step ran if the trace has this. Without one it always
   * runs (e.g. the request itself).
   */
  metric?: Metric
  /** In a live run, the caption when a later step ran but this one didn't. */
  skipped?: string
}

/** One real request, to replay in a sequence diagram: what its trace says the server did. */
export type LiveRun = {
  /** Each step the trace reports, with its time in ms, or null where it gives none. */
  steps: ReadonlyMap<Metric, number | null>
  /** How it ended: the caption of the last step that ran. */
  outcome?: string
}

/** The explanation shown next to a form. */
export type Flow = {
  title: string
  subtitle: string
  steps: FlowStep[]
  /** Who takes part, left to right: shown as a sequence diagram (SequenceDiagram), played step by step. */
  lanes?: Lane[]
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

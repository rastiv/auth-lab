import type { AnimationEvent, CSSProperties } from 'react'
import { useState } from 'react'
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import { iconsMedia } from 'morphico/sets/media'
import type { Flow, Lane, LiveRun, Message } from './FlowDiagram'
import { formatMs } from './format-ms'
import { MorphIcon } from './MorphIcon'
import styles from './SequenceDiagram.module.css'

/** One arrow drawn, its dot travelling from end to end: as `--row-ms` in the CSS. */
const ROW_MS = 600
/** Time to read a step's caption once its arrows are drawn, by its length. */
const READ_BASE_MS = 1500
const READ_MS_PER_CHAR = 35

type Mode = 'playing' | 'paused' | 'ended'

/**
 * A flow as a sequence diagram: who talks to whom, one step at a time. Each
 * step draws its arrows, then its caption stays for a time to read (a line
 * along the card's bottom edge shows it running out) and the next one comes.
 * It plays once; it can be paused, stepped through or replayed. With reduced
 * motion nothing moves by itself: it starts paused, the arrows already drawn.
 *
 * Given a `live` run (a real request), it replays that instead: only the
 * steps that ran, with their real times on the arrows; the rest stay faint.
 */
export function SequenceDiagram({
  flow,
  live,
  waiting = false,
}: {
  flow: Flow & { lanes: Lane[] }
  live?: LiveRun
  /** Out of sight (e.g. under the form on a phone): held until scrolled to. */
  waiting?: boolean
}) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const { lanes, steps } = flow
  const [step, setStep] = useState(0)
  const [mode, setMode] = useState<Mode>(reduced ? 'paused' : 'playing')
  // A new run of the same step (e.g. a replay) draws its arrows again.
  const [run, setRun] = useState(0)
  // The step shown before, on its way out of the card (none at first).
  const [previous, setPrevious] = useState<number | null>(null)

  const show = (next: number, nextMode: Mode) => {
    if (next !== step) setPrevious(step)
    setStep(next)
    setMode(nextMode)
    setRun((r) => r + 1)
  }
  // Each of a part's versions, stacked: the shown one, the one leaving, the rest hidden.
  const versionOf = (index: number) =>
    index === step
      ? `${styles.shown} ${previous === null ? '' : styles.enter}`
      : index === previous
        ? styles.leave
        : ''
  // Choosing a step takes over from the autoplay: it stays until Play.
  const choose = (next: number) => show(next, 'paused')
  const toggle = () => {
    if (mode === 'playing') setMode('paused')
    else if (mode === 'paused') setMode('playing')
    else show(0, 'playing')
  }
  // In a live run: whether each step ran, and the last one that did.
  const ran = steps.map(({ metric }) => !live || !metric || live.steps.has(metric))
  const lastRan = ran.lastIndexOf(true)
  // What a step's card says: in a live run, how it ended, or why a step never ran.
  const captionOf = (index: number) => {
    const { caption, skipped } = steps[index]
    if (!live) return caption
    if (ran[index]) return index === lastRan && live.outcome ? live.outcome : caption
    if (index < lastRan) return skipped ?? 'Skipped in this request.'
    return `Not reached: the request stopped at “${steps[lastRan].title}”.`
  }
  // A step's time in the live run, for the arrows that stand for it.
  const timeOf = (message: Message) => {
    const ms = live && message.metric ? live.steps.get(message.metric) : undefined
    return typeof ms === 'number' ? formatMs(ms) : undefined
  }

  // The caption's time ran out: on to the next step (in a live run, the next that ran).
  const onTimeUp = (event: AnimationEvent) => {
    if (event.target !== event.currentTarget) return
    const next = ran.indexOf(true, step + 1)
    if (next !== -1) show(next, 'playing')
    else setMode('ended')
  }

  const center = (lane: Lane) => ((lanes.indexOf(lane) + 0.5) / lanes.length) * 100
  const current = steps[step]
  const drawMs = (current.messages?.length ?? 0) * ROW_MS
  const readMs = READ_BASE_MS + captionOf(step).length * READ_MS_PER_CHAR

  return (
    <div
      className={`${styles.root} ${waiting ? styles.held : ''}`}
      style={
        {
          '--lanes': lanes.length,
          '--rows': steps.reduce((rows, s) => rows + (s.messages?.length ?? 0), 0),
          '--row-ms': `${ROW_MS}ms`,
        } as CSSProperties
      }
    >
      {/* The picture of the steps below: the caption card says it in words. */}
      <div className={`${styles.diagram} ${lanes.length > 4 ? styles.crowded : ''}`} aria-hidden>
        <div className={styles.lanes}>
          {lanes.map(({ label, icon: Icon }) => (
            <span key={label} className={styles.lane}>
              <span className={styles.laneIcon}>
                <Icon size={16} aria-hidden />
              </span>
              {label}
            </span>
          ))}
        </div>
        <div className={styles.body}>
          <div className={styles.lifelines}>
            {lanes.map((lane) => (
              <span key={lane.label} className={styles.lifeline} style={{ left: `${center(lane)}%` }} />
            ))}
          </div>
          {steps.map((s, index) => {
            const state = index < step ? styles.done : index === step ? styles.current : styles.future
            return (
              <div
                // A new run remounts the current step, so its arrows draw again.
                key={index === step ? `${index}-${run}` : index}
                className={`${styles.step} ${state} ${ran[index] ? '' : styles.missed}`}
                onClick={() => choose(index)}
              >
                {/* The step's icon, as on the card below: they read as one. */}
                <span className={styles.marker}>
                  <s.icon size={16} aria-hidden />
                </span>
                {s.messages?.map((message, row) => (
                  <MessageRow
                    key={row}
                    message={message}
                    time={timeOf(message)}
                    center={center}
                    first={lanes[0]}
                    delay={row * ROW_MS}
                  />
                ))}
              </div>
            )
          })}
        </div>
      </div>

      <div className={styles.card} role="group" aria-roledescription="carousel" aria-label={flow.title}>
        {/* Only what differs changes: the icon and the number roll (back when
            going back), the title and caption fade over. Each part holds every
            step's version in one cell, so it is as big as its biggest and
            nothing around it jumps. */}
        <div
          className={`${styles.slide} ${previous !== null && previous > step ? styles.back : ''}`}
          aria-live={mode === 'playing' ? 'off' : 'polite'}
        >
          <span className={`${styles.icon} ${styles.roll}`}>
            {steps.map(({ icon: Icon, title }, index) => (
              <span key={title} className={versionOf(index)}>
                <Icon size={18} aria-hidden />
              </span>
            ))}
          </span>
          <span className={styles.heading}>
            <span className={styles.counter}>
              Step{' '}
              <span className={`${styles.digit} ${styles.roll}`}>
                {steps.map(({ title }, index) => (
                  <span key={title} className={versionOf(index)} aria-hidden={index !== step}>
                    {index + 1}
                  </span>
                ))}
              </span>{' '}
              of {steps.length}
            </span>
            <span className={`${styles.title} ${styles.fade}`}>
              {steps.map(({ title }, index) => (
                <span key={title} className={versionOf(index)} aria-hidden={index !== step}>
                  {title}
                </span>
              ))}
            </span>
          </span>
          <span className={`${styles.caption} ${styles.fade}`}>
            {steps.map(({ title }, index) => (
              <span key={title} className={versionOf(index)} aria-hidden={index !== step}>
                {captionOf(index)}
              </span>
            ))}
          </span>
        </div>
        <div className={styles.controls}>
          <button
            type="button"
            className={styles.control}
            onClick={() => choose(step - 1)}
            disabled={step === 0}
            aria-label="Previous step"
          >
            <ChevronLeft size={16} aria-hidden />
          </button>
          <button
            type="button"
            className={styles.control}
            onClick={() => choose(step + 1)}
            disabled={step === steps.length - 1}
            aria-label="Next step"
          >
            <ChevronRight size={16} aria-hidden />
          </button>
          <button
            type="button"
            className={styles.control}
            onClick={toggle}
            aria-label={mode === 'playing' ? 'Pause' : mode === 'paused' ? 'Play' : 'Replay'}
          >
            {/* Play and Pause morph into each other. morphico has no Replay
                icon, so at the end Lucide's spins in instead. */}
            {mode === 'ended' ? (
              <RotateCcw size={16} className={styles.replay} aria-hidden />
            ) : (
              <MorphIcon set={iconsMedia} state={mode === 'playing' ? 'pause' : 'play'} size="16px" />
            )}
          </button>
        </div>
        {mode !== 'ended' && (
          <span className={styles.timeTrack}>
            <span
              key={`${step}-${run}`}
              className={`${styles.timeLeft} ${mode === 'paused' ? styles.stopped : ''}`}
              style={{ animationDelay: `${drawMs}ms`, animationDuration: `${readMs}ms` }}
              onAnimationEnd={onTimeUp}
            />
          </span>
        )}
      </div>
    </div>
  )
}

function MessageRow({
  message: { from, to, label, reply = false },
  time,
  center,
  first,
  delay,
}: {
  message: Message
  /** In a live run, the real time of the step this arrow stands for. */
  time?: string
  center: (lane: Lane) => number
  /** The leftmost lane. */
  first: Lane
  delay: number
}) {
  const style = { '--delay': `${delay}ms` } as CSSProperties
  if (from === to) {
    return (
      <div className={styles.row} style={style}>
        <span className={styles.work} style={{ left: `${center(from)}%` }}>
          {label}
          {time && <span className={styles.time}> · {time}</span>}
        </span>
      </div>
    )
  }
  const start = center(from)
  const end = center(to)
  // Centred on an arrow from the first lane, a long label would stick out
  // over the step numbers: it starts at that lane's line instead.
  const fromEdge = from === first || to === first
  return (
    <div className={styles.row} style={style}>
      <span
        className={`${styles.arrow} ${end < start ? styles.leftward : ''} ${reply ? styles.reply : ''} ${fromEdge ? styles.fromEdge : ''}`}
        style={{ left: `${Math.min(start, end)}%`, width: `${Math.abs(end - start)}%` }}
      >
        <span className={styles.label}>
          {label}
          {time && <span className={styles.time}> · {time}</span>}
        </span>
        <span className={styles.line} />
        <svg className={styles.head} viewBox="0 0 8 10" width="8" height="10">
          <path d="M1 1l6 4-6 4" />
        </svg>
        <span className={styles.dot} />
      </span>
    </div>
  )
}

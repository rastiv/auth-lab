import { clip, type ClipShape } from 'morphico'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import styles from './ClipSwap.module.css'

/** The old card lets go of its background (as long as FormCard's `faded` transition). */
const FADE_MS = 250
/** The new card opens over it (FaceStage glides the face just as long). */
const REVEAL_MS = 750
// Fast, then settling.
const easeOpen = (progress: number) => 1 - (1 - progress) ** 3

/**
 * How big the shape's square must be, in diameters of the circle that covers
 * the layer from the origin: a circle fills its square, a shield leaves room
 * at its sides and bottom tip.
 */
const COVER: Partial<Record<ClipShape, number>> = { circle: 1, shield: 2 }

/** A click (or key press) this recent is the one that asked for the swap. */
const ASKED_MS = 1500

type Point = { x: number; y: number }

/** The point in the element's box (clamped to it) and the square that covers it all from there. */
function placement(element: HTMLElement, origin: Point | null, shape: ClipShape) {
  const box = element.getBoundingClientRect()
  const x = origin ? Math.min(Math.max(origin.x - box.left, 0), box.width) : box.width / 2
  const y = origin ? Math.min(Math.max(origin.y - box.top, 0), box.height) : box.height / 2
  const reach = Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y))
  const size = Math.ceil(2 * reach * (COVER[shape] ?? 2)) + 2
  return { x: `${x}px`, y: `${y}px`, size: `${size}px` }
}

type Swap<K> =
  | { phase: 'idle'; to: K; id: number }
  /** Only `from` is on the page, its background going. */
  | { phase: 'fading'; from: K; to: K; id: number }
  /** `to` opens over `from`. */
  | { phase: 'revealing'; from: K; to: K; id: number }

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** The next swap when `current` changes to `next`. */
function changed<K>(swap: Swap<K>, next: K): Swap<K> {
  const id = swap.id + 1
  if (reducedMotion()) return { phase: 'idle', to: next, id }
  switch (swap.phase) {
    case 'idle':
      return { phase: 'fading', from: swap.to, to: next, id }
    case 'fading':
      // Back where it started: it gets its background back.
      return next === swap.from ? { phase: 'idle', to: next, id } : { ...swap, to: next }
    case 'revealing':
      // Asked from the half-open card: it is the one that goes now.
      return { phase: 'fading', from: swap.to, to: next, id }
  }
}

/**
 * Swaps what it shows for `current` in one move: the shown layer lets go of
 * its background (`children(key, true)`), then the next one opens over it
 * through a shape (a circle) from where you clicked, then the old one goes.
 * Each layer is keyed by its `key`, so a screen keeps its state while it
 * leaves, and comes back afresh. A layer on its way out is inert. Without
 * animation for reduced motion.
 */
export function ClipSwap<K extends string>({
  current,
  shape = 'circle',
  children,
}: {
  current: K
  shape?: ClipShape
  /** `leaving`: on its way out, shown without its background. */
  children: (key: K, leaving: boolean) => ReactNode
}) {
  const [swap, setSwap] = useState<Swap<K>>({ phase: 'idle', to: current, id: 0 })
  if (current !== swap.to) setSwap(changed(swap, current))

  const entering = useRef<HTMLDivElement>(null)
  const asked = useRef<(Point & { at: number }) | null>(null)

  // Where the swap was asked for: the pointer, or the focused control on a key press.
  useEffect(() => {
    function onPointer(event: PointerEvent) {
      asked.current = { x: event.clientX, y: event.clientY, at: performance.now() }
    }
    function onKey(event: KeyboardEvent) {
      const focused = document.activeElement
      if ((event.key !== 'Enter' && event.key !== ' ') || !(focused instanceof HTMLElement)) return
      const box = focused.getBoundingClientRect()
      asked.current = { x: box.left + box.width / 2, y: box.top + box.height / 2, at: performance.now() }
    }
    document.addEventListener('pointerdown', onPointer, true)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('pointerdown', onPointer, true)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [])

  const { phase, id } = swap

  useEffect(() => {
    if (phase !== 'fading') return
    const timer = setTimeout(
      () => setSwap((now) => (now.id === id && now.phase === 'fading' ? { ...now, phase: 'revealing' } : now)),
      FADE_MS,
    )
    return () => clearTimeout(timer)
  }, [phase, id])

  // Cut to nothing before it's painted, then open.
  useLayoutEffect(() => {
    const element = entering.current
    if (phase !== 'revealing' || !element) return
    const recent = asked.current && performance.now() - asked.current.at < ASKED_MS ? asked.current : null
    const { x, y, size } = placement(element, recent, shape)
    const cut = clip(element, shape, { x, y, size: '0px', duration: 0 })
    void cut.to({ size, duration: REVEAL_MS, easing: easeOpen }).then(({ interrupted }) => {
      if (!interrupted) setSwap((now) => (now.id === id ? { phase: 'idle', to: now.to, id } : now))
    })
    return () => cut.destroy()
  }, [phase, id, shape])

  const layers = swap.phase === 'idle' ? [swap.to] : swap.phase === 'fading' ? [swap.from] : [swap.from, swap.to]

  return (
    <div className={styles.stack}>
      {layers.map((key) => {
        const leaving = swap.phase !== 'idle' && key === swap.from
        return (
          <div
            key={key}
            ref={swap.phase === 'revealing' && key === swap.to ? entering : undefined}
            className={`${styles.layer} ${leaving ? '' : styles.top}`}
            inert={leaving}
          >
            {children(key, leaving)}
          </div>
        )
      })}
    </div>
  )
}

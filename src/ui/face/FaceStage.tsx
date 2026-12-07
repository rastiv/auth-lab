import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react'
import styles from './FaceStage.module.css'
import { WatchingFace } from './WatchingFace'

type FaceProps = ComponentProps<typeof WatchingFace>
type Driver = { slot: HTMLElement; props: FaceProps }
type Drive = (driver: Driver | null, slot: HTMLElement, leaving?: boolean) => void

const StageContext = createContext<Drive | null>(null)

/**
 * One face for a row of screens that replace each other (the signed-out
 * screens): it lies over them, so it stays on screen, unclipped, while they
 * swap (ClipSwap). Each screen puts a <FaceSlot> where its face belongs; the
 * face glides there and follows that screen's form.
 */
export function FaceStage({ children }: { children: ReactNode }) {
  const stageRef = useRef<HTMLDivElement>(null)
  const [driver, setDriver] = useState<Driver | null>(null)
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)

  const drive = useCallback<Drive>(
    (next, slot, leaving = false) =>
      setDriver((current) => {
        // A screen on its way out keeps the face only until the next one takes
        // it (e.g. it nods at the form's success while the message opens).
        if (leaving && current?.slot !== slot) return current
        // A screen that goes lets go only of its own slot: the next screen has
        // usually taken over in the same commit already.
        return next ?? (current?.slot === slot ? null : current)
      }),
    [],
  )

  const slot = driver?.slot

  // Over its slot, which moves when the content changes height (the column
  // is centred) or the window is resized. The stage itself may keep its size
  // while a screen grows inside it (e.g. the Turnstile checkbox appears), so
  // every box between the slot and the stage is watched too.
  useLayoutEffect(() => {
    const stage = stageRef.current
    if (!stage || !slot) return
    function place() {
      if (!stage || !slot?.isConnected) return
      const box = stage.getBoundingClientRect()
      const target = slot.getBoundingClientRect()
      setAt({ x: target.left - box.left, y: target.top - box.top })
    }
    place()
    const observer = new ResizeObserver(place)
    for (let box: HTMLElement | null = slot; box && box !== stage; box = box.parentElement) {
      observer.observe(box)
    }
    observer.observe(stage)
    window.addEventListener('resize', place)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [slot])

  return (
    <StageContext.Provider value={drive}>
      <div ref={stageRef} className={styles.stage}>
        {children}
        {driver && at && (
          <div
            className={styles.face}
            style={{ transform: `translate(${at.x}px, ${at.y}px)` }}
          >
            <WatchingFace {...driver.props} />
          </div>
        )}
      </div>
    </StageContext.Provider>
  )
}

/**
 * Where a screen's face goes. Inside a <FaceStage> it only keeps the room and
 * hands its props to the stage's one face; anywhere else (e.g. a dialog) it
 * is the face itself.
 */
export function FaceSlot(props: FaceProps) {
  const drive = useContext(StageContext)
  const slotRef = useRef<HTMLDivElement>(null)

  // Every render: the face follows this screen's form as it changes (a screen
  // on its way out is inert, see ClipSwap).
  useLayoutEffect(() => {
    const slot = slotRef.current
    if (drive && slot) drive({ slot, props }, slot, slot.closest('[inert]') !== null)
  })
  useEffect(() => {
    const slot = slotRef.current
    return () => {
      if (drive && slot) drive(null, slot)
    }
  }, [drive])

  if (!drive) return <WatchingFace {...props} />
  return <div ref={slotRef} className={styles.slot} aria-hidden="true" />
}

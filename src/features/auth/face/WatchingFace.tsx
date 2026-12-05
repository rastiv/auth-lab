import { face, type Face, type FaceExpression } from 'morphico'
import { useEffect, type CSSProperties, type RefObject } from 'react'
import { useMorphLayer } from '@/ui/useMorphLayer'
import styles from './WatchingFace.module.css'

export type WatchedForm = {
  /** The `name` of the field with the focus (its input or its button). */
  focus: string | null
  email: string
  emailValid: boolean
  passwordVisible: boolean
  /** Only the length: the face never needs the password itself. */
  passwordLength: number
  /** The last submit failed the form's own checks (a field is wrong). */
  failed: boolean
  /** The form did its job, e.g. the account was created. */
  succeeded: boolean
  /** A link under the mouse (marked with faceFor()): the face looks at it. */
  hovered: HTMLElement | null
  /** The server said no: worried until the message is gone or you type. */
  alarmed: boolean
  /** The message on screen, to look at. */
  toast: HTMLElement | null
  /** Shown when nothing else is going on, instead of 'normal' (e.g. 'sad' for a dead link). */
  resting?: FaceExpression
}

const TYPING_FIELDS = ['email', 'password']

/** The link to look at: only while no one is typing in the email or password. */
const hoveredLink = ({ focus, hovered }: WatchedForm) =>
  focus && TYPING_FIELDS.includes(focus) ? null : hovered

// The face (and its pupils) follow the caret along the text it reads: fully
// right after TEXT_SPAN characters.
const TEXT_SPAN = 28
const LEAN_PX = 10

/** How much text the face reads along: the email, or the password once it's shown. */
function readLength({ focus, email, passwordVisible, passwordLength }: WatchedForm) {
  if (focus === 'email') return email.length
  if (focus === 'password' && passwordVisible) return passwordLength
  return null
}

/** What the face shows follows from the form, most important first. */
function expressionFor(state: WatchedForm): FaceExpression {
  const { focus, email, emailValid, passwordVisible, failed } = state
  const link = hoveredLink(state)
  if (state.succeeded) return 'excited'
  if (link) return link.dataset.face as FaceExpression
  if (state.alarmed) return 'worried'
  if (failed) return 'disappointed'
  // Eyes shut while you type a password, peeking with one eye once you show it.
  if (focus === 'password') return passwordVisible ? 'wink-right' : 'asleep'
  if (focus === 'email') return email === '' ? 'curious' : emailValid ? 'smiling' : 'focused'
  if (email !== '' && !emailValid) return 'confused'
  return state.resting ?? 'normal'
}

/**
 * A face above a form that reads along as you type your email, shuts its
 * eyes for the password and looks at the links you point at. Decorative:
 * hidden from screen readers.
 */
export function WatchingFace({
  form,
  state,
  failures,
  faceRef,
}: {
  form: RefObject<HTMLFormElement | null>
  state: WatchedForm
  /** Counts failed submits; each new one shakes the head. */
  failures: number
  /** Gets the face, for movements the form times itself (a shake before a toast). */
  faceRef?: RefObject<Face | null>
}) {
  const { hostRef, layerRef } = useMorphLayer<Face>((element) => face(element, 'normal'))
  const expression = expressionFor(state)
  const link = hoveredLink(state)
  const { focus, alarmed, toast } = state
  // Not reading along while it looks at a link or worries about a message.
  const length = link || alarmed ? null : readLength(state)

  // Declared after useMorphLayer, so the face exists by the time this runs.
  useEffect(() => {
    if (!faceRef) return
    faceRef.current = layerRef.current
    return () => {
      faceRef.current = null
    }
  }, [faceRef, layerRef])

  useEffect(() => {
    void layerRef.current?.to(expression)
  }, [expression, layerRef])

  // The pupils follow a link under the mouse, look at a message, and read
  // the email (or the shown password) along as it's typed.
  useEffect(() => {
    const guard = layerRef.current
    const field = focus && form.current?.elements.namedItem(focus)
    if (!guard) return
    if (link) {
      guard.look(link)
    } else if (alarmed && toast) {
      guard.look(toast)
    } else if (length !== null && field instanceof HTMLInputElement) {
      const box = field.getBoundingClientRect()
      const share = Math.min(length, TEXT_SPAN) / TEXT_SPAN
      guard.look(box.left + box.width * share, box.top + box.height / 2)
    } else {
      guard.look()
    }
  }, [link, alarmed, toast, focus, length, form, layerRef])

  useEffect(() => {
    if (failures > 0) void layerRef.current?.react('shake')
  }, [failures, layerRef])

  const leanX = length !== null ? (Math.min(length, TEXT_SPAN) / TEXT_SPAN - 0.5) * 2 * LEAN_PX : 0
  // Looks down at the text it's reading and at a message under the button;
  // up and away from a hidden password.
  const leanY = length !== null || alarmed ? 6 : focus === 'password' ? -4 : 0

  return (
    <div
      ref={hostRef}
      className={styles.face}
      style={{ '--lean-x': `${leanX}px`, '--lean-y': `${leanY}px` } as CSSProperties}
      aria-hidden="true"
    />
  )
}

import { face, type Face, type FaceExpression } from 'morphico'
import { useEffect, type CSSProperties, type RefObject } from 'react'
import { useMorphLayer } from '../useMorphLayer'
import styles from './WatchingFace.module.css'

export type WatchedForm = {
  /** The `name` of the field with the focus (its input or its button). */
  focus: string | null
  email: string
  emailValid: boolean
  passwordVisible: boolean
  /** Of the focused password field. Only the length: the face never needs the password itself. */
  passwordLength: number
  /** How much of a 2FA code is typed, 0 to 1 (not the code itself). */
  codeProgress: number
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
  /** The form was sent and waits for the server: the face watches the button. */
  busy: boolean
  /** Shown when nothing else is going on, instead of 'normal' (e.g. 'sad' for a dead link). */
  resting?: FaceExpression
}

/**
 * What kind of field has the focus. Any field with "password" in its name is
 * one (e.g. currentPassword, newPassword on the account page).
 */
function kindOf(focus: string | null) {
  if (focus === 'email' || focus === 'code') return focus
  if (focus && /password/i.test(focus)) return 'password'
  return null
}

/** The link to look at: only while no one is typing in a field or waiting. */
const hoveredLink = ({ focus, hovered, busy }: WatchedForm) =>
  kindOf(focus) || busy ? null : hovered

// Wide-eyed, holding its breath with you (focused squints too much: it looks asleep).
const BUSY_EXPRESSION: FaceExpression = 'wonder'

// The face (and its pupils) follow the caret along the text it reads: fully
// right after TEXT_SPAN characters, or across a code's boxes as they fill.
const TEXT_SPAN = 28
const LEAN_PX = 10

/**
 * How far along the field the caret is, 0 to 1: in the email, the code, or
 * the password once it's shown. null when the face isn't reading.
 */
function readShare({ focus, email, passwordVisible, passwordLength, codeProgress }: WatchedForm) {
  const kind = kindOf(focus)
  if (kind === 'email') return Math.min(email.length, TEXT_SPAN) / TEXT_SPAN
  if (kind === 'password' && passwordVisible) return Math.min(passwordLength, TEXT_SPAN) / TEXT_SPAN
  if (kind === 'code') return codeProgress
  return null
}

/** What the face shows follows from the form, most important first. */
function expressionFor(state: WatchedForm): FaceExpression {
  const { email, emailValid, passwordVisible, failed } = state
  const focus = kindOf(state.focus)
  const link = hoveredLink(state)
  if (state.succeeded) return 'excited'
  // Waiting with you: over any earlier worry, since you've tried again.
  if (state.busy) return BUSY_EXPRESSION
  if (link) return link.dataset.face as FaceExpression
  if (state.alarmed) return 'worried'
  if (failed) return 'disappointed'
  // Eyes shut while you type a password, peeking with one eye once you show it.
  if (focus === 'password') return passwordVisible ? 'wink-right' : 'asleep'
  // Like the email: smiling once every box is filled (the mask allows only
  // characters that fit, so a full code has the right shape).
  if (focus === 'code') {
    return state.codeProgress === 0 ? 'curious' : state.codeProgress === 1 ? 'smiling' : 'focused'
  }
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
  // Transparent pupils are cut out of the eyes: whatever is behind the face
  // (a screen, a dialog, either theme) shows through.
  const { hostRef, layerRef } = useMorphLayer<Face>((element) =>
    face(element, 'normal', { pupilColor: 'transparent' }),
  )
  const expression = expressionFor(state)
  const link = hoveredLink(state)
  const { focus, alarmed, toast, busy } = state
  // Not reading along while it looks at a link, waits, or worries about a message.
  const share = link || busy || alarmed ? null : readShare(state)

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

  // The pupils watch the button while the form waits, follow a link under
  // the mouse, look at a message, and read the email (or the shown password)
  // along as it's typed.
  useEffect(() => {
    const guard = layerRef.current
    const field = focus && form.current?.elements.namedItem(focus)
    const button = busy && form.current?.querySelector('button[type=submit]')
    if (!guard) return
    if (button) {
      guard.look(button)
    } else if (link) {
      guard.look(link)
    } else if (alarmed && toast) {
      guard.look(toast)
    } else if (share !== null && field instanceof HTMLInputElement) {
      const box = field.getBoundingClientRect()
      guard.look(box.left + box.width * share, box.top + box.height / 2)
    } else {
      guard.look()
    }
  }, [busy, link, alarmed, toast, focus, share, form, layerRef])

  useEffect(() => {
    if (failures > 0) void layerRef.current?.react('shake')
  }, [failures, layerRef])

  const leanX = share !== null ? (share - 0.5) * 2 * LEAN_PX : 0
  // Looks down at the text it's reading, the button it waits on and a message
  // under it; up and away from a hidden password.
  const leanY =
    share !== null || busy || alarmed ? 6 : kindOf(focus) === 'password' ? -4 : 0

  return (
    <div
      ref={hostRef}
      className={styles.face}
      style={{ '--lean-x': `${leanX}px`, '--lean-y': `${leanY}px` } as CSSProperties}
      aria-hidden="true"
    />
  )
}

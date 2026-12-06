import type { Face, FaceExpression } from 'morphico'
import { useRef, useState, type ChangeEvent, type FocusEvent, type PointerEvent } from 'react'
import { email as emailSchema } from '@shared/validation'
import { useBusy } from '../useBusy'
import type { WatchedForm } from './WatchingFace'

/** The `data-field` around a focused input or its button, e.g. "password". */
function fieldOf(target: EventTarget) {
  return target instanceof HTMLElement
    ? (target.closest<HTMLElement>('[data-field]')?.dataset.field ?? null)
    : null
}

/**
 * Everything the face watches on a form: spread the returned props on the
 * screen, the form, its fields (email, passwords or a 2FA code) and the face.
 * The email lives with the caller (shared by the signed-out screens).
 * `resting` replaces the face's 'normal' when nothing else is going on.
 */
export function useWatchedForm(
  email: string,
  setEmail: (email: string) => void,
  resting?: FaceExpression,
) {
  const formRef = useRef<HTMLFormElement>(null)
  const [focus, setFocus] = useState<string | null>(null)
  const [passwordVisible, setPasswordVisible] = useState(false)
  // Only the lengths, per field name: the face never needs a password itself.
  const [passwordLengths, setPasswordLengths] = useState<Record<string, number>>({})
  const [codeProgress, setCodeProgress] = useState(0)
  const [codeResets, setCodeResets] = useState(0)
  const [failed, setFailed] = useState(false)
  const [failures, setFailures] = useState(0)
  const [succeeded, setSucceeded] = useState(false)
  const [hovered, setHovered] = useState<HTMLElement | null>(null)
  // A server error: the face worries and shakes its head, then the toast
  // drops down under the submit button and the face looks at it until it's
  // gone (or you type again).
  const faceRef = useRef<Face | null>(null)
  const [alarmed, setAlarmed] = useState(false)
  const [toast, setToast] = useState<{
    id: number
    message: string
    dismissed?: boolean
  } | null>(null)
  const [toastElement, setToastElement] = useState<HTMLElement | null>(null)
  const toastCount = useRef(0)
  // Here rather than in each form, so the face knows when the form is waiting.
  const busy = useBusy()

  const state: WatchedForm = {
    focus,
    email,
    emailValid: emailSchema.safeParse(email).success,
    passwordVisible,
    passwordLength: (focus && passwordLengths[focus]) || 0,
    codeProgress,
    failed,
    succeeded,
    hovered,
    alarmed,
    toast: toastElement,
    busy: busy.active,
    resting,
  }

  return {
    email,
    /** The form's request: start() and `await stop()` it; pass `busy.active` to its submit Button. */
    busy,
    /** How long the password typed in a field is, e.g. for "8 more to go". */
    passwordLength: (name = 'password') => passwordLengths[name] ?? 0,
    /** A submit failed: the face is disappointed and shakes its head. */
    fail() {
      setFailed(true)
      setFailures((count) => count + 1)
    },
    /**
     * The server said no: the face worries and shakes its head, and only then
     * the message drops in (a new one replaces the last).
     */
    async serverError(message: string) {
      setAlarmed(true)
      setToast(null)
      await faceRef.current?.react('shake')
      setToast({ id: ++toastCount.current, message })
    },
    toast,
    toastProps: {
      ref: setToastElement,
      dismissed: toast?.dismissed ?? false,
      onHidden() {
        setToast(null)
        setAlarmed(false)
      },
    },
    /**
     * A password was wrong: empty its field and put the caret back in it. A
     * wrong password is often nearly the right one, or one from another site,
     * so it shouldn't stay on screen a click on the eye away.
     */
    clearPassword(name = 'password') {
      const field = formRef.current?.elements.namedItem(name)
      if (!(field instanceof HTMLInputElement)) return
      // Set directly, not as typing: no onChange, so the form's live checks
      // don't flag the empty field before the person has typed again.
      field.value = ''
      setPasswordLengths((lengths) => ({ ...lengths, [name]: 0 }))
      field.focus()
    },
    /**
     * A code was wrong: empty boxes, caret in the first. The CodeField keeps
     * its own value, so give it key={codeResets} and autoFocus: a new key
     * remounts it empty, and autoFocus focuses it again.
     */
    clearCode() {
      setCodeResets((count) => count + 1)
      setCodeProgress(0)
    },
    codeResets,
    /** A submit worked: the face is happy and nods (resolves once it has). */
    async succeed() {
      setSucceeded(true)
      await faceRef.current?.react('nod')
    },
    /** Back to an empty form, e.g. to try another email after a success. */
    retry() {
      setSucceeded(false)
      setEmail('')
      // The form was gone, and a removed field sends no blur.
      setFocus(null)
      setPasswordLengths({})
      setCodeProgress(0)
      setPasswordVisible(false)
    },
    /** Typing again: the disappointment (and the worry) is over. */
    edited() {
      setFailed(false)
      setAlarmed(false)
    },
    screenProps: {
      onPointerOver(event: PointerEvent<HTMLElement>) {
        // A tap is not a hover: on touch screens the face would stay stuck on a link.
        if (event.pointerType === 'touch' || !(event.target instanceof Element)) return
        setHovered(event.target.closest<HTMLElement>('[data-face]'))
      },
      onPointerLeave: () => setHovered(null),
    },
    formProps: {
      ref: formRef,
      // Sending again (valid or not): the last server error is old news, so
      // it slides away. Capture runs before the form's own onSubmit.
      onSubmitCapture: () => setToast((shown) => shown && { ...shown, dismissed: true }),
      onFocus: (event: FocusEvent<HTMLFormElement>) => setFocus(fieldOf(event.target)),
      onBlur(event: FocusEvent<HTMLFormElement>) {
        // Moving within the form is handled by the next onFocus.
        if (!event.currentTarget.contains(event.relatedTarget)) setFocus(null)
      },
    },
    emailProps: {
      value: email,
      onChange: (event: ChangeEvent<HTMLInputElement>) => setEmail(event.target.value),
    },
    passwordProps: {
      onChange: ({ target }: ChangeEvent<HTMLInputElement>) =>
        setPasswordLengths((lengths) => ({ ...lengths, [target.name]: target.value.length })),
      onVisibleChange: setPasswordVisible,
    },
    codeProps: {
      onFill: (filled: number, total: number) => setCodeProgress(filled / total),
    },
    faceProps: { form: formRef, state, failures, faceRef },
  }
}

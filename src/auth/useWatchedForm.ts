import { useRef, useState, type ChangeEvent, type FocusEvent, type PointerEvent } from 'react'
import { email as emailSchema } from '../../shared/validation'
import type { WatchedForm } from './WatchingFace'

/** The `data-field` around a focused input or its button, e.g. "password". */
function fieldOf(target: EventTarget) {
  return target instanceof HTMLElement
    ? (target.closest<HTMLElement>('[data-field]')?.dataset.field ?? null)
    : null
}

/**
 * Everything the face watches on a screen with an email and a password:
 * spread the returned props on the screen, the form, the two fields and the
 * face.
 */
export function useWatchedForm() {
  const formRef = useRef<HTMLFormElement>(null)
  const [email, setEmail] = useState('')
  const [focus, setFocus] = useState<string | null>(null)
  const [passwordVisible, setPasswordVisible] = useState(false)
  // Only the length: the face never needs the password itself.
  const [passwordLength, setPasswordLength] = useState(0)
  const [failed, setFailed] = useState(false)
  const [failures, setFailures] = useState(0)
  const [succeeded, setSucceeded] = useState(false)
  const [hovered, setHovered] = useState<HTMLElement | null>(null)

  const state: WatchedForm = {
    focus,
    email,
    emailValid: emailSchema.safeParse(email).success,
    passwordVisible,
    passwordLength,
    failed,
    succeeded,
    hovered,
  }

  return {
    email,
    passwordLength,
    /** A submit failed: the face is disappointed and shakes its head. */
    fail() {
      setFailed(true)
      setFailures((count) => count + 1)
    },
    /** A submit worked: the face is happy and nods. */
    succeed: () => setSucceeded(true),
    /** Back to an empty form, e.g. to try another email after a success. */
    retry() {
      setSucceeded(false)
      setEmail('')
      // The form was gone, and a removed field sends no blur.
      setFocus(null)
      setPasswordLength(0)
      setPasswordVisible(false)
    },
    /** Typing again: the disappointment is over. */
    edited: () => setFailed(false),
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
      onChange: (event: ChangeEvent<HTMLInputElement>) =>
        setPasswordLength(event.target.value.length),
      onVisibleChange: setPasswordVisible,
    },
    faceProps: { form: formRef, state, failures },
  }
}

import { X } from 'lucide-react'
import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react'
import styles from './Dialog.module.css'
import miscStyles from './Misc.module.css'

/**
 * A modal over the page, built on the native <dialog>: it keeps the focus
 * inside, makes the page behind inert and closes on Escape. A click on the
 * backdrop closes it too. Mount it to open it; onClose unmounts it.
 */
export function Dialog({
  label,
  onClose,
  children,
}: {
  /** For screen readers; the visible heading is part of the children. */
  label: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  // Where the press started: selecting text in a field and letting go over
  // the backdrop must not close the dialog.
  const pressedBackdrop = useRef(false)

  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    // The page behind doesn't scroll while the dialog is open.
    const root = document.documentElement
    const overflow = root.style.overflow
    root.style.overflow = 'hidden'
    return () => {
      dialog?.close()
      root.style.overflow = overflow
    }
  }, [])

  // The card fills the <dialog>, so only the backdrop targets the dialog itself.
  const onBackdrop = (event: MouseEvent) => event.target === event.currentTarget

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-label={label}
      onMouseDown={(event) => {
        pressedBackdrop.current = onBackdrop(event)
      }}
      onClick={(event) => {
        if (pressedBackdrop.current && onBackdrop(event)) onClose()
      }}
      // Escape: the browser would close it by itself; we unmount it instead.
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <div className={styles.card}>
        {children}
        {/* After the content: opening focuses the first field, not this button. */}
        <button
          type="button"
          className={`${miscStyles.iconButton} ${styles.close}`}
          onClick={onClose}
          aria-label="Close"
        >
          <X size={16} aria-hidden />
        </button>
      </div>
    </dialog>
  )
}

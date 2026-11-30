import { icon, type Icon, type IconOptions } from 'morphico'
import { useEffect, useRef } from 'react'

/**
 * A morphico icon that morphs to `state` whenever it changes. Hidden from
 * screen readers: the button around it carries the label.
 */
export function MorphIcon({
  set,
  state,
  size = '18px',
}: {
  set: IconOptions['set']
  state: string
  size?: string
}) {
  const element = useRef<HTMLSpanElement>(null)
  const instance = useRef<Icon | null>(null)
  const latestState = useRef(state)

  useEffect(() => {
    if (!element.current) return
    instance.current = icon(element.current, latestState.current, { set, size })
    return () => {
      instance.current?.destroy()
      instance.current = null
    }
  }, [set, size])

  useEffect(() => {
    latestState.current = state
    instance.current?.to(state)
  }, [state])

  return <span ref={element} aria-hidden="true" style={{ display: 'inline-flex' }} />
}

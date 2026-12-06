import { useEffect, useState } from 'react'

/**
 * For content that animates in: true while the content with this `key` has
 * not been on screen yet (e.g. the explanation under the form on a phone),
 * so it waits out of sight and comes in once it's scrolled to. Once seen, it
 * stays seen; on screen already, it comes in at once. Give `watch` as the
 * ref of the content's box (one that stays while the content changes).
 */
export function useWaitForView<T extends Element>(key: string) {
  const [element, setElement] = useState<T | null>(null)
  const [inView, setInView] = useState(false)
  const [seen, setSeen] = useState<string | null>(null)

  useEffect(() => {
    if (!element) return
    // A third of it in sight: enough to see it come.
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      threshold: 0.3,
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])

  // In sight when it changes: no wait, not even one frame (React renders
  // again at once, before anything is painted).
  if (inView && seen !== key) setSeen(key)

  return { watch: setElement, waiting: seen !== key }
}

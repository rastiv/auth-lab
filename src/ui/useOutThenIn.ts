import { useEffect, useEffectEvent, useState } from 'react'

/**
 * For content that goes before the next one comes: keeps showing the last
 * `value` while `leaving` (for its way out), and shows the new one `ms`
 * after `key` changed. Asked again before then, the wait starts over (and
 * `leaving` takes the old content back from wherever it is). At once for
 * reduced motion.
 */
export function useOutThenIn<T>(value: T, key: string, ms: number) {
  const [shown, setShown] = useState({ key, value })
  const changed = shown.key !== key
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  // The latest value, without restarting the wait: only a new key does that
  // (a value can be a new object on every render).
  const showLatest = useEffectEvent(() => setShown({ key, value }))

  useEffect(() => {
    if (!changed) return
    const timer = setTimeout(showLatest, reduced ? 0 : ms)
    return () => clearTimeout(timer)
  }, [changed, reduced, key, ms])

  return { shown: shown.value, shownKey: shown.key, leaving: changed && !reduced }
}

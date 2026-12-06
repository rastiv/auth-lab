import { useRef, useState } from 'react'

/**
 * The least time a button stays busy. A fast answer (50 ms locally) would flip
 * "Signing in…" back to "Sign in" within a few frames, which reads as a glitch
 * rather than as work done.
 */
export const MIN_BUSY_MS = 500

/**
 * Busy state for a Button: start() when the request begins, `await stop()`
 * when it's over. stop() waits out the rest of MIN_BUSY_MS first, counted from
 * start(), so time already spent (e.g. waiting for the captcha) counts too.
 */
export function useBusy() {
  const [active, setActive] = useState(false)
  const startedAt = useRef(0)

  return {
    active,
    start() {
      startedAt.current = performance.now()
      setActive(true)
    },
    async stop() {
      const left = startedAt.current + MIN_BUSY_MS - performance.now()
      if (left > 0) await new Promise((resolve) => setTimeout(resolve, left))
      setActive(false)
    },
  }
}

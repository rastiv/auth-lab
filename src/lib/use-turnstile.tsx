import { useCallback, useRef, useState } from 'react'
import { TurnstileWidget } from './turnstile-widget'

/** Shown when no token arrives: Turnstile failed, was blocked, or never answered. */
export const CAPTCHA_FAILED =
  "We couldn't confirm you're human. Check your connection and try again."

// Long enough for a visitor to notice and click an interactive challenge.
const WAIT_LIMIT_MS = 30_000

type Waiter = (token: string | undefined) => void

/**
 * A Turnstile widget plus the token it produces. The form never waits for it
 * up front: headers() hands over the token if it is ready, or waits for it,
 * so the check stays invisible unless Cloudflare asks the visitor to click.
 * Tokens are single-use (the server redeems them with Cloudflare), so call
 * reset() after every submit.
 */
export function useTurnstile() {
  const [generation, setGeneration] = useState(0)
  // Refs, not state: nothing on screen depends on the token.
  const token = useRef<string>(undefined)
  const failed = useRef(false)
  const waiting = useRef(new Set<Waiter>())

  const settle = useCallback((value: string | undefined) => {
    for (const waiter of waiting.current) waiter(value)
    waiting.current.clear()
  }, [])

  const onToken = useCallback(
    (value: string | undefined) => {
      token.current = value
      if (!value) return
      failed.current = false
      settle(value)
    },
    [settle],
  )

  const onError = useCallback(() => {
    failed.current = true
    settle(undefined)
  }, [settle])

  const reset = useCallback(() => {
    token.current = undefined
    failed.current = false
    // A new key remounts the widget, which issues a fresh token (and retries
    // loading the script if that failed).
    setGeneration((n) => n + 1)
  }, [])

  /**
   * Better-Auth's captcha plugin reads the token from this header. Resolves to
   * undefined if no token comes; show CAPTCHA_FAILED then.
   */
  const headers = useCallback(async () => {
    if (failed.current) reset()
    const value =
      token.current ??
      (await new Promise<string | undefined>((resolve) => {
        waiting.current.add(resolve)
        setTimeout(() => {
          if (waiting.current.delete(resolve)) resolve(undefined)
        }, WAIT_LIMIT_MS)
      }))
    return value ? { 'x-captcha-response': value } : undefined
  }, [reset])

  return {
    reset,
    headers,
    widget: <TurnstileWidget key={generation} onToken={onToken} onError={onError} />,
  }
}

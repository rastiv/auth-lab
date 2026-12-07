import { useEffect, useRef } from 'react'

declare global {
  interface ImportMetaEnv {
    readonly VITE_TURNSTILE_SITE_KEY: string
  }
  interface Window {
    turnstile?: {
      render(
        container: HTMLElement,
        options: {
          sitekey: string
          appearance: 'always' | 'execute' | 'interaction-only'
          size: 'normal' | 'flexible' | 'compact'
          theme: 'light' | 'dark'
          callback: (token: string) => void
          'expired-callback': () => void
          'error-callback': () => void
        },
      ): string
      remove(widgetId: string): void
    }
  }
}

// Loaded on first use and shared by every widget on the page.
let scriptPromise: Promise<void> | undefined

function loadScript() {
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => {
      scriptPromise = undefined
      reject(new Error('Failed to load Turnstile'))
    }
    document.head.append(script)
  })
  return scriptPromise
}

export function TurnstileWidget({
  onToken,
  onError,
}: {
  onToken: (token: string | undefined) => void
  /** The script didn't load or the challenge failed: no token is coming. */
  onError: () => void
}) {
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let widgetId: string | undefined
    let unmounted = false
    loadScript()
      .then(() => {
        if (unmounted || !container.current || !window.turnstile) return
        widgetId = window.turnstile.render(container.current, {
          sitekey: import.meta.env.VITE_TURNSTILE_SITE_KEY,
          // Every request is still verified; the widget only becomes visible
          // when Cloudflare asks the visitor to click.
          appearance: 'interaction-only',
          // As wide as the fields (at least 300px); the inside is Cloudflare's
          // iframe, so theme and width are all we can style.
          size: 'flexible',
          // Our theme, not the system's: they can differ (src/ui/ThemeToggle.tsx).
          theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
          callback: onToken,
          'expired-callback': () => onToken(undefined),
          'error-callback': () => {
            onToken(undefined)
            onError()
          },
        })
      })
      .catch((error: unknown) => {
        console.error(error)
        if (!unmounted) onError()
      })
    return () => {
      unmounted = true
      if (widgetId) window.turnstile?.remove(widgetId)
    }
  }, [onToken, onError])

  return <div ref={container} />
}

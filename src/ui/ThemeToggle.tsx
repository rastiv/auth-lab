import { iconsTheme } from 'morphico/sets/theme'
import { useState } from 'react'
import styles from './Misc.module.css'
import { MorphIcon } from './MorphIcon'

type Theme = 'light' | 'dark'

function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

/**
 * Light by default; the choice is remembered in this browser. index.html
 * applies it before the first paint.
 */
export function ThemeToggle() {
  const [theme, setTheme] = useState(currentTheme)
  const next: Theme = theme === 'dark' ? 'light' : 'dark'

  function toggle() {
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem('theme', next)
    } catch {
      // Storage can be blocked; the theme still applies until the page reloads.
    }
    setTheme(next)
  }

  return (
    <button
      type="button"
      className={styles.iconButton}
      onClick={toggle}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
    >
      {/* Shows the theme you'd switch to: a moon in light mode. */}
      <MorphIcon set={iconsTheme} state={next} />
    </button>
  )
}

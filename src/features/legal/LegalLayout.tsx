import { ArrowLeft } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Brand } from '@/ui/Misc'
import { ThemeToggle } from '@/ui/ThemeToggle'
import styles from './Legal.module.css'

/** A plain reading page: the brand (back home) and theme on top, the text on one card. */
export function LegalLayout({
  title,
  updated,
  children,
}: {
  title: string
  /** e.g. "5 December 2026" */
  updated: string
  children: ReactNode
}) {
  useEffect(() => {
    document.title = `${title} · auth-lab`
  }, [title])

  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <a href="/" className={styles.home} aria-label="auth-lab, back to the start">
          <Brand className={styles.brand} />
        </a>
        <ThemeToggle />
      </header>

      <main className={styles.card}>
        <a href="/" className={styles.back}>
          <ArrowLeft size={16} aria-hidden />
          Back to auth-lab
        </a>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.updated}>Last updated: {updated}</p>
        <div className={styles.text}>{children}</div>
      </main>

      <footer className={styles.footer}>
        <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a>
      </footer>
    </div>
  )
}

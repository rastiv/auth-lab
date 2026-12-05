import { useEffect, useState } from 'react'
import { authClient } from '@/lib/auth-client'

export type Account = NonNullable<
  Awaited<ReturnType<typeof authClient.listAccounts>>['data']
>[number]

/**
 * The account's sign-in methods (one row each in the account table). Two
 * sections need them: the methods themselves, and 2FA (only with a password).
 */
export function useAccounts() {
  const [accounts, setAccounts] = useState<Account[]>()
  const [error, setError] = useState<string>()
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let ignore = false
    authClient.listAccounts().then(({ data, error }) => {
      if (ignore) return
      setAccounts(data ?? [])
      setError(error?.message)
    })
    return () => {
      ignore = true
    }
  }, [version])

  return { accounts, error, reload: () => setVersion((n) => n + 1) }
}

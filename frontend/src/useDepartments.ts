import { useEffect, useState } from 'react'
import { api, liveMode } from './liveApi'
import { departments } from './fixtures'
export function useDepartments(onError?: (message: string) => void) {
  const [names, setNames] = useState<string[]>(liveMode ? [] : departments)
  useEffect(() => {
    if (!liveMode) return
    let active = true
    api<{ name: string; active: boolean }[]>('/departments')
      .then((rows) => {
        if (active) setNames(rows.filter((r) => r.active).map((r) => r.name))
      })
      .catch((e) => {
        if (active) onError?.(e.message)
      })
    return () => {
      active = false
    }
  }, [onError])
  return names
}

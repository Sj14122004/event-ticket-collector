import { useCallback, useEffect, useState } from 'react'

export interface Loaded<T> {
  data: T | undefined
  error: string
  loading: boolean
  /** Fetch again, keeping what's shown until the new data arrives. */
  reload: () => void
  setData: (data: T) => void
}

/** Runs `load` on mount and whenever `key` changes; ignores answers that arrive after a newer request. */
export function useLoad<T>(load: () => Promise<T>, key = ''): Loaded<T> {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const [answered, setAnswered] = useState('')
  const request = `${key}#${version}`

  useEffect(() => {
    let current = true
    load()
      .then((result) => {
        if (!current) return
        setData(result)
        setError('')
      })
      .catch((reason: Error) => current && setError(reason.message))
      .finally(() => current && setAnswered(request))
    return () => {
      current = false
    }
    // `load` is a fresh function each render; `request` says when to run again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  return { data, error, loading: answered !== request, reload, setData }
}

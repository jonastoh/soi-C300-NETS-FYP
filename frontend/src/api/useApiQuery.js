import { useEffect, useMemo, useState } from 'react'
import { requestJson } from './client.js'

export default function useApiQuery(url) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState(null)
  const request = useMemo(() => ({ url, attempt }), [url, attempt])

  useEffect(() => {
    const controller = new AbortController()
    requestJson(request.url, { signal: controller.signal }).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ request, data })
      },
      (error) => {
        if (!controller.signal.aborted) setResult({ request, error: error.message, errorCode: error.code })
      },
    )
    return () => controller.abort()
  }, [request])

  const current = result?.request === request ? result : null
  return {
    data: current?.data,
    error: current?.error,
    errorCode: current?.errorCode,
    loading: current === null,
    retry: () => setAttempt((previous) => previous + 1),
    updateData: (update) => setResult((previous) => previous?.request === request && previous.data
      ? { ...previous, data: update(previous.data) }
      : previous),
  }
}

import { useEffect, useRef } from 'react'

export function useVisiblePolling(callback, intervalMs, enabled = true) {
  const callbackRef = useRef(callback)
  useEffect(() => { callbackRef.current = callback }, [callback])

  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return
    const visibilityEvent = 'visibilitychange'
    let timer = null
    const start = () => {
      if (intervalMs > 0 && timer == null) timer = setInterval(() => callbackRef.current(), intervalMs)
    }
    const stop = () => {
      if (timer != null) { clearInterval(timer); timer = null }
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        callbackRef.current()
        start()
      } else {
        stop()
      }
    }
    if (document.visibilityState === 'visible') start()
    document.addEventListener(visibilityEvent, handleVisibility)
    return () => {
      stop()
      document.removeEventListener(visibilityEvent, handleVisibility)
    }
  }, [intervalMs, enabled])
}

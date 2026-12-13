import { useEffect, useState } from 'react'

export interface TimeLeft {
  days: number
  hours: number
  minutes: number
  seconds: number
  done: boolean
}

function timeLeft(target: Date): TimeLeft {
  const ms = Math.max(0, target.getTime() - Date.now())
  const seconds = Math.floor(ms / 1000)
  return {
    days: Math.floor(seconds / 86400),
    hours: Math.floor((seconds % 86400) / 3600),
    minutes: Math.floor((seconds % 3600) / 60),
    seconds: seconds % 60,
    done: ms === 0,
  }
}

/** Time remaining until `target`, updated every `intervalMs`. */
export function useCountdown(target: Date, intervalMs = 1000): TimeLeft {
  const [left, setLeft] = useState(() => timeLeft(target))
  useEffect(() => {
    const timer = setInterval(() => setLeft(timeLeft(target)), intervalMs)
    return () => clearInterval(timer)
  }, [target, intervalMs])
  return left
}

/** "2h 15m", "3d 4h" or "now". */
export function formatTimeLeft({ days, hours, minutes, done }: TimeLeft): string {
  if (done) return 'now'
  if (days > 0) return `${days}d ${hours}h`
  return `${hours}h ${minutes}m`
}

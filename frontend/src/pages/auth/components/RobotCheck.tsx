import { useEffect, useRef, useState } from 'react'
import { PLACEHOLDER_CAPTCHA_TOKEN } from '../../../services/authService'
import { loadTurnstile, TURNSTILE_SITE_KEY } from '../../../services/turnstile'
import { Checkbox } from './Checkbox'

interface RobotCheckProps {
  /** Called with a token once the check is passed, and with null when that token lapses. */
  onTokenChange: (token: string | null) => void
  error?: string
}

/**
 * The human check shown after repeated failed logins: Cloudflare Turnstile when a site key is
 * set, otherwise a placeholder checkbox (development only; the backend refuses it in production).
 * Each token works once, so the parent remounts this (new `key`) after every login attempt.
 */
export function RobotCheck({ onTokenChange, error }: RobotCheckProps) {
  return (
    <div className="rounded-lg border border-zinc-300 bg-zinc-50 px-3.5 py-2">
      {TURNSTILE_SITE_KEY ? (
        <>
          <TurnstileWidget siteKey={TURNSTILE_SITE_KEY} onTokenChange={onTokenChange} />
          {error && <p className="pt-1 text-sm text-accent-deep">{error}</p>}
        </>
      ) : (
        <PlaceholderCheck onTokenChange={onTokenChange} error={error} />
      )}
      <p className="pb-1 text-xs text-zinc-500">Added after 3 failed attempts to keep your account safe.</p>
    </div>
  )
}

function PlaceholderCheck({ onTokenChange, error }: RobotCheckProps) {
  const [checked, setChecked] = useState(false)
  return (
    <Checkbox
      id="robot-check"
      checked={checked}
      error={error}
      onChange={(next) => {
        setChecked(next)
        onTokenChange(next ? PLACEHOLDER_CAPTCHA_TOKEN : null)
      }}
    >
      I am not a robot
    </Checkbox>
  )
}

function TurnstileWidget({ siteKey, onTokenChange }: { siteKey: string; onTokenChange: (token: string | null) => void }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const onTokenChangeRef = useRef(onTokenChange)
  const [loadFailed, setLoadFailed] = useState(false)

  useEffect(() => {
    onTokenChangeRef.current = onTokenChange
  })

  useEffect(() => {
    let cancelled = false
    let widgetId: string | undefined
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !containerRef.current) return
        widgetId = turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme: 'light',
          size: 'flexible',
          callback: (token) => onTokenChangeRef.current(token),
          'expired-callback': () => onTokenChangeRef.current(null),
          'error-callback': () => onTokenChangeRef.current(null),
        })
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true)
      })
    return () => {
      cancelled = true
      if (widgetId !== undefined) window.turnstile?.remove(widgetId)
    }
  }, [siteKey])

  if (loadFailed) {
    return <p className="py-2 text-sm text-accent-deep">The robot check could not load. Check your connection and refresh the page.</p>
  }
  return <div ref={containerRef} className="min-h-[65px] pt-1" data-testid="turnstile" />
}

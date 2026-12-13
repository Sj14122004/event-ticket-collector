/** Cloudflare Turnstile, the "not a robot" check. The backend verifies its tokens with Cloudflare. */

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

/** Set VITE_TURNSTILE_SITE_KEY in frontend/.env; without it the placeholder checkbox is used. */
export const TURNSTILE_SITE_KEY: string | undefined = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim() || undefined

interface TurnstileRenderOptions {
  sitekey: string
  theme: 'light' | 'dark' | 'auto'
  size: 'normal' | 'flexible' | 'compact'
  callback: (token: string) => void
  'expired-callback': () => void
  'error-callback': () => void
}

export interface Turnstile {
  render(container: HTMLElement, options: TurnstileRenderOptions): string | undefined
  remove(widgetId: string): void
}

declare global {
  interface Window {
    turnstile?: Turnstile
  }
}

let scriptLoad: Promise<Turnstile> | null = null

/** Loads Cloudflare's script once and resolves with its API. */
export function loadTurnstile(): Promise<Turnstile> {
  scriptLoad ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile did not start')))
    script.onerror = () => {
      scriptLoad = null // let a later attempt try again
      script.remove()
      reject(new Error('Turnstile could not load'))
    }
    document.head.append(script)
  })
  return scriptLoad
}

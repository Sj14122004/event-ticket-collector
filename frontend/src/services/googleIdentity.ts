/**
 * Google's sign-in popup (Google Identity Services, authorization-code flow). The popup hands
 * back a one-time code; the backend swaps it for the user's Google profile. Only authService
 * uses this file.
 */

const SCRIPT_URL = 'https://accounts.google.com/gsi/client'
const CLIENT_ID: string | undefined = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || undefined

/** True when VITE_GOOGLE_CLIENT_ID is set in frontend/.env. */
export const isGoogleSignInConfigured = CLIENT_ID !== undefined

/** The person closed Google's popup or said no: nothing to report. */
export class GooglePopupClosedError extends Error {}

interface GoogleCodeClientConfig {
  client_id: string
  scope: string
  ux_mode: 'popup'
  callback: (response: { code?: string; error?: string }) => void
  error_callback: (error: { type: string }) => void
}

declare global {
  interface Window {
    google?: { accounts: { oauth2: { initCodeClient(config: GoogleCodeClientConfig): { requestCode(): void } } } }
  }
}

let scriptLoad: Promise<void> | null = null

/** Loads Google's script once. Call it early: the popup has to open straight from a click. */
export function preloadGoogleSignIn(): Promise<void> {
  if (!isGoogleSignInConfigured) return Promise.resolve()
  scriptLoad ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => {
      scriptLoad = null // let a later visit try again
      script.remove()
      reject(new Error('Google sign-in could not load. Check your connection and try again.'))
    }
    document.head.append(script)
  })
  return scriptLoad
}

/**
 * Opens Google's popup and resolves with the one-time code. Call it directly in a click handler,
 * before any `await`, or the browser may block the popup.
 */
export function requestGoogleCode(): Promise<string> {
  return new Promise((resolve, reject) => {
    const oauth2 = window.google?.accounts.oauth2
    if (!CLIENT_ID || !oauth2) {
      void preloadGoogleSignIn().catch(() => {})
      reject(new Error('Google sign-in is still loading. Try again in a moment.'))
      return
    }
    oauth2
      .initCodeClient({
        client_id: CLIENT_ID,
        scope: 'openid email profile',
        ux_mode: 'popup',
        callback: ({ code, error }) => {
          if (code) resolve(code)
          else reject(error === 'access_denied' ? new GooglePopupClosedError() : new Error('Google sign-in did not go through. Try again.'))
        },
        error_callback: ({ type }) => {
          reject(type === 'popup_closed' ? new GooglePopupClosedError() : new Error('Google’s window could not open. Allow pop-ups for this site and try again.'))
        },
      })
      .requestCode()
  })
}

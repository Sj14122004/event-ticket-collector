/** Checks a human-verification token (the "I am not a robot" step). */
export interface CaptchaVerifier {
  verify(token: string): Promise<boolean>
}

/** Token sent by the frontend's placeholder "I am not a robot" checkbox. */
export const PLACEHOLDER_CAPTCHA_TOKEN = 'placeholder-human-check-passed'

/**
 * Development stand-in for a real human check. It only proves the box was ticked, so the
 * configuration refuses to use it in production.
 */
export class PlaceholderCaptchaVerifier implements CaptchaVerifier {
  async verify(token: string): Promise<boolean> {
    return token === PLACEHOLDER_CAPTCHA_TOKEN
  }
}

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

/** Cloudflare Turnstile. Fails closed: any error counts as a failed check. */
export class TurnstileCaptchaVerifier implements CaptchaVerifier {
  private readonly secretKey: string
  private readonly fetchFn: typeof fetch

  constructor(secretKey: string, fetchFn: typeof fetch = fetch) {
    this.secretKey = secretKey
    this.fetchFn = fetchFn
  }

  async verify(token: string): Promise<boolean> {
    try {
      const response = await this.fetchFn(TURNSTILE_VERIFY_URL, {
        method: 'POST',
        body: new URLSearchParams({ secret: this.secretKey, response: token }),
        signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) return false
      const result = (await response.json()) as { success?: boolean }
      return result.success === true
    } catch {
      return false
    }
  }
}

import { PLACEHOLDER_CAPTCHA_TOKEN, PlaceholderCaptchaVerifier, TurnstileCaptchaVerifier } from '../../src/modules/auth/captchaVerifier'

describe('PlaceholderCaptchaVerifier', () => {
  const verifier = new PlaceholderCaptchaVerifier()

  it('accepts the token the placeholder checkbox sends', async () => {
    await expect(verifier.verify(PLACEHOLDER_CAPTCHA_TOKEN)).resolves.toBe(true)
  })

  it('rejects anything else', async () => {
    await expect(verifier.verify('something-else')).resolves.toBe(false)
  })
})

describe('TurnstileCaptchaVerifier', () => {
  function fakeFetch(response: { ok: boolean; body: unknown } | Error) {
    const calls: { url: string; init: RequestInit }[] = []
    const fetchFn = async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} })
      if (response instanceof Error) throw response
      return new Response(JSON.stringify(response.body), { status: response.ok ? 200 : 500 })
    }
    return { calls, fetchFn: fetchFn as typeof fetch }
  }

  it('asks Cloudflare to check the token with the secret key', async () => {
    const { calls, fetchFn } = fakeFetch({ ok: true, body: { success: true } })
    const verifier = new TurnstileCaptchaVerifier('turnstile-secret', fetchFn)

    await expect(verifier.verify('widget-token')).resolves.toBe(true)
    expect(calls[0].url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify')
    const body = new URLSearchParams(String(calls[0].init.body))
    expect(body.get('secret')).toBe('turnstile-secret')
    expect(body.get('response')).toBe('widget-token')
  })

  it('rejects a token Cloudflare does not accept', async () => {
    const { fetchFn } = fakeFetch({ ok: true, body: { success: false } })
    await expect(new TurnstileCaptchaVerifier('secret', fetchFn).verify('bad')).resolves.toBe(false)
  })

  it('fails closed when Cloudflare cannot be reached', async () => {
    const { fetchFn } = fakeFetch(new Error('network down'))
    await expect(new TurnstileCaptchaVerifier('secret', fetchFn).verify('token')).resolves.toBe(false)
  })

  it('fails closed when Cloudflare returns an error status', async () => {
    const { fetchFn } = fakeFetch({ ok: false, body: { success: true } })
    await expect(new TurnstileCaptchaVerifier('secret', fetchFn).verify('token')).resolves.toBe(false)
  })
})

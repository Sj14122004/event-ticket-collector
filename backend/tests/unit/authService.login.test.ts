import { CaptchaRequiredError, InvalidCredentialsError } from '../../src/shared/errors'
import { asha, createAuthHarness } from '../support/authServiceHarness'
import { FakeCaptchaVerifier } from '../support/inMemoryAuthStores'

const DAY = 24 * 60 * 60 * 1000

async function harnessWithAsha() {
  const harness = createAuthHarness()
  await harness.service.register(asha)
  return harness
}

/** Runs a login that must fail, and returns the error it failed with. */
async function failedLogin(promise: Promise<unknown>) {
  try {
    await promise
  } catch (error) {
    return error as InvalidCredentialsError
  }
  throw new Error('Expected the login to fail')
}

describe('AuthService: log in', () => {
  afterEach(() => jest.useRealTimers())

  it('logs in with the right password, whatever the email case', async () => {
    const { service, tokens } = await harnessWithAsha()
    const result = await service.login({ email: 'ASHA@example.com ', password: asha.password })

    expect(result.user).toMatchObject({ name: 'Asha Rao', email: 'asha@example.com' })
    expect(tokens.verify(result.token)?.userId).toBe(result.user.id)
  })

  it('rejects a wrong password', async () => {
    const { service } = await harnessWithAsha()
    await expect(service.login({ email: asha.email, password: 'wrong-password' })).rejects.toBeInstanceOf(InvalidCredentialsError)
  })

  it('answers an unknown email exactly like a wrong password', async () => {
    const { service } = await harnessWithAsha()
    const unknown = await failedLogin(service.login({ email: 'nobody@example.com', password: asha.password }))
    const wrong = await failedLogin(service.login({ email: asha.email, password: 'wrong-password' }))

    expect(unknown).toBeInstanceOf(InvalidCredentialsError)
    expect(unknown.message).toBe(wrong.message)
  })

  it('asks for a human check from the third failed attempt', async () => {
    const { service } = await harnessWithAsha()
    const attempt = () => failedLogin(service.login({ email: asha.email, password: 'wrong-password' }))

    expect((await attempt()).details).toEqual({ captchaRequired: false })
    expect((await attempt()).details).toEqual({ captchaRequired: false })
    expect((await attempt()).details).toEqual({ captchaRequired: true })
  })

  describe('after 3 failed attempts', () => {
    async function harnessAfterThreeFailures() {
      const harness = await harnessWithAsha()
      for (let i = 0; i < 3; i++) await failedLogin(harness.service.login({ email: asha.email, password: 'wrong-password' }))
      return harness
    }

    it('blocks even the right password until the human check is passed', async () => {
      const { service } = await harnessAfterThreeFailures()
      await expect(service.login({ email: asha.email, password: asha.password })).rejects.toBeInstanceOf(CaptchaRequiredError)
    })

    it('rejects a human check that does not verify', async () => {
      const { service } = await harnessAfterThreeFailures()
      const login = service.login({ email: asha.email, password: asha.password, captchaToken: 'forged-token' })
      await expect(login).rejects.toBeInstanceOf(CaptchaRequiredError)
    })

    it('logs in once the human check passes, then forgets the earlier failures', async () => {
      const { service } = await harnessAfterThreeFailures()
      const captchaToken = FakeCaptchaVerifier.VALID_TOKEN
      await expect(service.login({ email: asha.email, password: asha.password, captchaToken })).resolves.toHaveProperty('token')

      const next = await failedLogin(service.login({ email: asha.email, password: 'wrong-password' }))
      expect(next.details).toEqual({ captchaRequired: false })
    })
  })

  it('keeps "remember me" users logged in for 30 days, others for 1 day', async () => {
    const { service, tokens } = await harnessWithAsha()
    const remembered = await service.login({ email: asha.email, password: asha.password, rememberMe: true })
    const session = await service.login({ email: asha.email, password: asha.password, rememberMe: false })

    jest.useFakeTimers({ now: Date.now() + 2 * DAY })
    expect(tokens.verify(remembered.token)).not.toBeNull()
    expect(tokens.verify(session.token)).toBeNull()
  })
})

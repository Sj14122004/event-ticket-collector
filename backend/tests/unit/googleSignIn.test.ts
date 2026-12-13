import { GoogleOAuthSignIn, UnconfiguredGoogleSignIn, type GoogleOAuthClient } from '../../src/modules/auth/googleSignIn'
import { GoogleSignInError, GoogleSignInUnavailableError } from '../../src/shared/errors'

const CLIENT_ID = 'client-id.apps.googleusercontent.com'
const ashaPayload = { sub: 'google-sub-asha', email: 'asha@example.com', email_verified: true, name: 'Asha Rao' }

interface FakeClientOptions {
  idToken?: string | null
  payload?: Record<string, unknown>
  rejectCode?: boolean
  rejectIdToken?: boolean
}

/** Stands in for google-auth-library's OAuth2Client and records what it was asked. */
function fakeGoogleClient({ idToken = 'google-id-token', payload = ashaPayload, rejectCode, rejectIdToken }: FakeClientOptions = {}) {
  const calls = { codes: [] as string[], verified: [] as { idToken: string; audience: string }[] }
  const client: GoogleOAuthClient = {
    async getToken(code) {
      calls.codes.push(code)
      if (rejectCode) throw new Error('invalid_grant')
      return { tokens: { id_token: idToken } }
    },
    async verifyIdToken(options) {
      calls.verified.push(options)
      if (rejectIdToken) throw new Error('Wrong recipient, payload audience != requiredAudience')
      return { getPayload: () => payload as never }
    },
  }
  return { client, calls }
}

describe('GoogleOAuthSignIn', () => {
  // Failures are logged for whoever sets up the Google client; keep the test output clean.
  beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => {}))
  afterEach(() => jest.restoreAllMocks())

  it('swaps the code for an ID token, checks it was issued for this app, and reads the profile', async () => {
    const { client, calls } = fakeGoogleClient()
    const profile = await new GoogleOAuthSignIn(CLIENT_ID, client).exchangeCode('popup-code')

    expect(calls.codes).toEqual(['popup-code'])
    expect(calls.verified).toEqual([{ idToken: 'google-id-token', audience: CLIENT_ID }])
    expect(profile).toEqual({ googleId: 'google-sub-asha', email: 'asha@example.com', emailVerified: true, name: 'Asha Rao' })
  })

  it('treats an email without email_verified as not verified', async () => {
    const { email_verified: _, ...unverified } = ashaPayload
    const { client } = fakeGoogleClient({ payload: unverified })
    await expect(new GoogleOAuthSignIn(CLIENT_ID, client).exchangeCode('code')).resolves.toMatchObject({ emailVerified: false })
  })

  it('uses the start of the email when Google sends no name', async () => {
    const { client } = fakeGoogleClient({ payload: { ...ashaPayload, name: '  ' } })
    await expect(new GoogleOAuthSignIn(CLIENT_ID, client).exchangeCode('code')).resolves.toMatchObject({ name: 'asha' })
  })

  it('shortens names to 100 characters', async () => {
    const { client } = fakeGoogleClient({ payload: { ...ashaPayload, name: 'A'.repeat(150) } })
    const { name } = await new GoogleOAuthSignIn(CLIENT_ID, client).exchangeCode('code')
    expect(name).toHaveLength(100)
  })

  it.each([
    ['Google rejects the code', { rejectCode: true }],
    ['Google sends no ID token', { idToken: null }],
    ['the ID token does not check out', { rejectIdToken: true }],
    ['the token has no email', { payload: { sub: 'google-sub-asha', name: 'Asha Rao' } }],
  ])('fails when %s', async (_, options) => {
    const { client } = fakeGoogleClient(options)
    await expect(new GoogleOAuthSignIn(CLIENT_ID, client).exchangeCode('code')).rejects.toBeInstanceOf(GoogleSignInError)
  })
})

describe('UnconfiguredGoogleSignIn', () => {
  it('says Google sign-in is not set up', async () => {
    await expect(new UnconfiguredGoogleSignIn().exchangeCode('any-code')).rejects.toBeInstanceOf(GoogleSignInUnavailableError)
  })
})

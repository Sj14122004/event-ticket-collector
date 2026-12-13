import { UnconfiguredGoogleSignIn } from '../../src/modules/auth/googleSignIn'
import { GoogleSignInUnavailableError } from '../../src/shared/errors'

describe('UnconfiguredGoogleSignIn', () => {
  it('says Google sign-in is not set up', async () => {
    await expect(new UnconfiguredGoogleSignIn().exchangeCode('any-code')).rejects.toBeInstanceOf(GoogleSignInUnavailableError)
  })
})

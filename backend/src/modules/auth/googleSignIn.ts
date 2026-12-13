import { GoogleSignInUnavailableError } from '../../shared/errors'

/** What Google tells us about the person who signed in. */
export interface GoogleProfile {
  /** Google's stable account id (the ID token's "sub"). */
  googleId: string
  email: string
  emailVerified: boolean
  /** 1 to 100 characters. */
  name: string
}

/** Swaps the one-time code from Google's sign-in popup for the user's Google profile. */
export interface GoogleSignIn {
  /** Throws GoogleSignInError when Google does not accept the code. */
  exchangeCode(code: string): Promise<GoogleProfile>
}

/** Used when no Google client is configured: every attempt says Google sign-in is not set up. */
export class UnconfiguredGoogleSignIn implements GoogleSignIn {
  async exchangeCode(_code: string): Promise<GoogleProfile> {
    throw new GoogleSignInUnavailableError()
  }
}

import type { TokenPayload } from 'google-auth-library'
import { GoogleSignInError, GoogleSignInUnavailableError } from '../../shared/errors'

const MAX_NAME_LENGTH = 100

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

/** The parts of google-auth-library's OAuth2Client used here, so tests can pass a stand-in. */
export interface GoogleOAuthClient {
  getToken(code: string): Promise<{ tokens: { id_token?: string | null } }>
  verifyIdToken(options: { idToken: string; audience: string }): Promise<{ getPayload(): TokenPayload | undefined }>
}

/**
 * Google's authorization-code flow in popup mode. The browser gets a one-time code from Google's
 * popup; this swaps it (with the client secret) for an ID token, then checks the token's signature,
 * issuer and expiry, and that it was issued to this app's client id. Any failure is a GoogleSignInError.
 */
export class GoogleOAuthSignIn implements GoogleSignIn {
  private readonly clientId: string
  private readonly client: GoogleOAuthClient

  constructor(clientId: string, client: GoogleOAuthClient) {
    this.clientId = clientId
    this.client = client
  }

  async exchangeCode(code: string): Promise<GoogleProfile> {
    let payload: TokenPayload | undefined
    try {
      const { tokens } = await this.client.getToken(code)
      if (!tokens.id_token) throw new Error('Google sent no ID token')
      payload = (await this.client.verifyIdToken({ idToken: tokens.id_token, audience: this.clientId })).getPayload()
    } catch (error) {
      // Logged for whoever sets up the Google client (e.g. a wrong secret); the user sees a plain message.
      console.warn(`Google sign-in failed: ${error instanceof Error ? error.message : String(error)}`)
      throw new GoogleSignInError()
    }

    if (!payload?.sub || !payload.email) throw new GoogleSignInError()
    return {
      googleId: payload.sub,
      email: payload.email,
      emailVerified: payload.email_verified === true,
      name: (payload.name?.trim() || payload.email.split('@')[0]).slice(0, MAX_NAME_LENGTH),
    }
  }
}

/** Used when no Google client is configured: every attempt says Google sign-in is not set up. */
export class UnconfiguredGoogleSignIn implements GoogleSignIn {
  async exchangeCode(_code: string): Promise<GoogleProfile> {
    throw new GoogleSignInUnavailableError()
  }
}

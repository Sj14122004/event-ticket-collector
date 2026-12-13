/** Checks a human-verification token (the "I am not a robot" step). */
export interface CaptchaVerifier {
  verify(token: string): Promise<boolean>
}

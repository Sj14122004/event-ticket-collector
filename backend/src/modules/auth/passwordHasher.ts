import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto'

export interface PasswordHasher {
  hash(password: string): Promise<string>
  verify(password: string, storedHash: string): Promise<boolean>
}

const KEY_LENGTH = 64
const SALT_BYTES = 16
/** Cost settings (N, r, p). N = 2^14 keeps a hash around 50 ms: slow for attackers, fine for logins. */
const COST: Required<Pick<ScryptOptions, 'N' | 'r' | 'p'>> = { N: 16384, r: 8, p: 1 }

function deriveKey(password: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // Async scrypt runs on libuv's thread pool, so hashing never blocks the event loop.
    scrypt(password, salt, KEY_LENGTH, { ...options, maxmem: 64 * 1024 * 1024 }, (error, key) =>
      error ? reject(error) : resolve(key),
    )
  })
}

/**
 * Password hashing with Node's built-in scrypt (no native add-ons to compile).
 * Stored format: `scrypt$N$r$p$<salt base64>$<key base64>`, so cost settings can change later
 * without breaking existing hashes.
 */
export class ScryptPasswordHasher implements PasswordHasher {
  async hash(password: string): Promise<string> {
    const salt = randomBytes(SALT_BYTES)
    const key = await deriveKey(password, salt, COST)
    return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64'), key.toString('base64')].join('$')
  }

  async verify(password: string, storedHash: string): Promise<boolean> {
    const [scheme, n, r, p, salt, key] = storedHash.split('$')
    if (scheme !== 'scrypt' || !salt || !key) return false

    const expected = Buffer.from(key, 'base64')
    const actual = await deriveKey(password, Buffer.from(salt, 'base64'), { N: Number(n), r: Number(r), p: Number(p) })
    // Constant-time comparison so response timing reveals nothing about the hash.
    return actual.length === expected.length && timingSafeEqual(actual, expected)
  }
}

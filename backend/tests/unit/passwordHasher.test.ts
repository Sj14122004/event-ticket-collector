import { ScryptPasswordHasher } from '../../src/modules/auth/passwordHasher'

describe('ScryptPasswordHasher', () => {
  const hasher = new ScryptPasswordHasher()

  it('verifies the password a hash was made from', async () => {
    const hash = await hasher.hash('Encore@123')
    await expect(hasher.verify('Encore@123', hash)).resolves.toBe(true)
  })

  it('rejects a different password', async () => {
    const hash = await hasher.hash('Encore@123')
    await expect(hasher.verify('encore@123', hash)).resolves.toBe(false)
  })

  it('never stores the password itself', async () => {
    const hash = await hasher.hash('Encore@123')
    expect(hash).not.toContain('Encore@123')
  })

  it('salts every hash, so the same password gives different hashes', async () => {
    const first = await hasher.hash('same-password')
    const second = await hasher.hash('same-password')
    expect(first).not.toBe(second)
  })

  it('treats a malformed stored hash as a mismatch instead of throwing', async () => {
    await expect(hasher.verify('anything', 'not-a-real-hash')).resolves.toBe(false)
  })
})

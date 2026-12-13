import { PgPasskeyRepository } from '../../src/modules/auth/postgres/pgPasskeyRepository'
import { PgUserRepository } from '../../src/modules/auth/postgres/pgUserRepository'
import type { NewPasskey } from '../../src/modules/auth/repositories'
import { PasskeyAlreadyRegisteredError } from '../../src/shared/errors'
import { createTestDatabase, type TestDatabase } from '../support/testDatabase'

describe('PgPasskeyRepository', () => {
  let db: TestDatabase
  let passkeys: PgPasskeyRepository
  let ashaId: string
  let raviId: string

  const passkeyFor = (userId: string, credentialId: string, name = 'Chrome on Windows'): NewPasskey => ({
    userId,
    credentialId,
    publicKey: new Uint8Array([1, 2, 3, 4, 5]),
    counter: 0,
    transports: ['internal', 'hybrid'],
    deviceType: 'multiDevice',
    backedUp: true,
    name,
  })

  beforeAll(async () => {
    db = await createTestDatabase()
    passkeys = new PgPasskeyRepository(db.pool)
  })
  beforeEach(async () => {
    await db.reset()
    const users = new PgUserRepository(db.pool)
    ashaId = (await users.create({ name: 'Asha Rao', email: 'asha@example.com', passwordHash: 'h' })).id
    raviId = (await users.create({ name: 'Ravi Shah', email: 'ravi@example.com', passwordHash: 'h' })).id
  })
  afterAll(() => db.close())

  it('stores a passkey and finds it by credential id, public key bytes intact', async () => {
    const created = await passkeys.create(passkeyFor(ashaId, 'cred-1'))

    expect(created).toEqual({
      ...passkeyFor(ashaId, 'cred-1'),
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      createdAt: expect.any(Date),
      lastUsedAt: null,
    })
    const found = await passkeys.findByCredentialId('cred-1')
    expect(found).toEqual(created)
    expect(Array.from(found!.publicKey)).toEqual([1, 2, 3, 4, 5])
  })

  it('returns null for an unknown credential', async () => {
    await expect(passkeys.findByCredentialId('cred-unknown')).resolves.toBeNull()
  })

  it('keeps several passkeys per user and lists only that user’s, oldest first', async () => {
    await passkeys.create(passkeyFor(ashaId, 'cred-1', 'Laptop'))
    await passkeys.create(passkeyFor(raviId, 'cred-2', 'Ravi phone'))
    await passkeys.create(passkeyFor(ashaId, 'cred-3', 'Phone'))

    const listed = await passkeys.listByUser(ashaId)
    expect(listed.map((passkey) => passkey.name)).toEqual(['Laptop', 'Phone'])
  })

  it('refuses the same credential twice', async () => {
    await passkeys.create(passkeyFor(ashaId, 'cred-1'))
    await expect(passkeys.create(passkeyFor(raviId, 'cred-1'))).rejects.toBeInstanceOf(PasskeyAlreadyRegisteredError)
  })

  it('records a login: new counter, backup state and time', async () => {
    const { id } = await passkeys.create(passkeyFor(ashaId, 'cred-1'))
    const usedAt = new Date('2026-12-13T10:00:00Z')
    await passkeys.recordUse(id, { counter: 7, backedUp: false, usedAt })

    await expect(passkeys.findByCredentialId('cred-1')).resolves.toMatchObject({ counter: 7, backedUp: false, lastUsedAt: usedAt })
  })

  it('deletes a passkey only for its owner', async () => {
    const { id } = await passkeys.create(passkeyFor(ashaId, 'cred-1'))

    await expect(passkeys.delete(raviId, id)).resolves.toBe(false)
    await expect(passkeys.delete(ashaId, 'not-a-uuid')).resolves.toBe(false)
    await expect(passkeys.delete(ashaId, id)).resolves.toBe(true)
    await expect(passkeys.findByCredentialId('cred-1')).resolves.toBeNull()
  })

  it('goes away with its user', async () => {
    await passkeys.create(passkeyFor(ashaId, 'cred-1'))
    await db.pool.query('DELETE FROM users WHERE id = $1', [ashaId])
    await expect(passkeys.findByCredentialId('cred-1')).resolves.toBeNull()
  })
})

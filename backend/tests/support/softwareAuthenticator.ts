/**
 * A passkey authenticator in software, for tests: it makes real P-256 keys and real signatures,
 * so the server's checks (challenge, origin, RP ID, signature, counter) run exactly as they would
 * against a phone or laptop.
 */
import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto'
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/server'
import { isoCBOR } from '@simplewebauthn/server/helpers'

interface StoredCredential {
  id: string
  privateKey: KeyObject
  userHandle: string
  counter: number
}

/** Ways to make a ceremony go wrong: answer for another site, RP ID or challenge. */
export interface CeremonyOverrides {
  origin?: string
  rpId?: string
  challenge?: string
}

export interface AssertionOverrides extends CeremonyOverrides {
  credentialId?: string
  userHandle?: string
  /** Report this signature counter instead of the next one. */
  counter?: number
}

const FLAG_USER_PRESENT = 0x01
const FLAG_USER_VERIFIED = 0x04
const FLAG_BACKUP_ELIGIBLE = 0x08
const FLAG_BACKED_UP = 0x10
const FLAG_ATTESTED_CREDENTIAL = 0x40

const sha256 = (data: Uint8Array | string) => createHash('sha256').update(data).digest()
const base64url = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64url')
const uint16 = (value: number) => Buffer.from([value >> 8, value & 0xff])
const uint32 = (value: number) => {
  const bytes = Buffer.alloc(4)
  bytes.writeUInt32BE(value)
  return bytes
}

export class SoftwareAuthenticator {
  readonly credentials: StoredCredential[] = []
  private readonly origin: string
  private readonly synced: boolean
  private readonly countsSignatures: boolean

  constructor(origin: string, { synced = false, countsSignatures = true } = {}) {
    this.origin = origin
    this.synced = synced
    this.countsSignatures = countsSignatures
  }

  /** navigator.credentials.create(): makes a new key pair and returns the "none" attestation. */
  createCredential(options: PublicKeyCredentialCreationOptionsJSON, overrides: CeremonyOverrides = {}): RegistrationResponseJSON {
    const rpId = overrides.rpId ?? options.rp.id ?? ''
    const credentialId = randomBytes(16)
    const { publicKey } = this.addKey(base64url(credentialId), options.user.id)
    const jwk = publicKey.export({ format: 'jwk' })
    const cosePublicKey = isoCBOR.encode(
      new Map<number, number | Uint8Array>([
        [1, 2], // kty: EC2
        [3, -7], // alg: ES256
        [-1, 1], // crv: P-256
        [-2, new Uint8Array(Buffer.from(jwk.x ?? '', 'base64url'))],
        [-3, new Uint8Array(Buffer.from(jwk.y ?? '', 'base64url'))],
      ]),
    )
    const authData = Buffer.concat([
      sha256(rpId),
      Buffer.from([this.flags() | FLAG_ATTESTED_CREDENTIAL]),
      uint32(0),
      Buffer.alloc(16), // AAGUID: all zeros, as with "none" attestation
      uint16(credentialId.length),
      credentialId,
      cosePublicKey,
    ])
    const attestationObject = isoCBOR.encode(
      new Map<string, string | Uint8Array | Map<string, string>>([
        ['fmt', 'none'],
        ['attStmt', new Map<string, string>()], // "none" attestation: an empty statement
        ['authData', new Uint8Array(authData)],
      ]),
    )
    const id = base64url(credentialId)
    return {
      id,
      rawId: id,
      type: 'public-key',
      response: {
        clientDataJSON: this.clientData('webauthn.create', options.challenge, overrides),
        attestationObject: base64url(attestationObject),
        transports: ['internal'],
      },
      clientExtensionResults: {},
      authenticatorAttachment: 'platform',
    }
  }

  /** navigator.credentials.get(): signs the challenge with a stored key (the newest, unless told which). */
  getAssertion(options: PublicKeyCredentialRequestOptionsJSON, overrides: AssertionOverrides = {}): AuthenticationResponseJSON {
    const rpId = overrides.rpId ?? options.rpId ?? ''
    const credential = overrides.credentialId
      ? this.credentials.find(({ id }) => id === overrides.credentialId)
      : this.credentials.at(-1)
    if (!credential) throw new Error('This authenticator has no such credential')
    if (this.countsSignatures) credential.counter += 1

    const authenticatorData = Buffer.concat([sha256(rpId), Buffer.from([this.flags()]), uint32(overrides.counter ?? credential.counter)])
    const clientDataJSON = this.clientData('webauthn.get', options.challenge, overrides)
    const signature = sign('sha256', Buffer.concat([authenticatorData, sha256(Buffer.from(clientDataJSON, 'base64url'))]), credential.privateKey)
    return {
      id: credential.id,
      rawId: credential.id,
      type: 'public-key',
      response: {
        clientDataJSON,
        authenticatorData: base64url(authenticatorData),
        signature: base64url(signature),
        userHandle: overrides.userHandle ?? credential.userHandle,
      },
      clientExtensionResults: {},
      authenticatorAttachment: 'platform',
    }
  }

  /** Holds a fresh key under someone else's credential id: an attacker who knows the (public) id. */
  addKey(credentialId: string, userHandle: string) {
    const keys = generateKeyPairSync('ec', { namedCurve: 'P-256' })
    this.credentials.push({ id: credentialId, privateKey: keys.privateKey, userHandle, counter: 0 })
    return keys
  }

  private flags(): number {
    const backup = this.synced ? FLAG_BACKUP_ELIGIBLE | FLAG_BACKED_UP : 0
    return FLAG_USER_PRESENT | FLAG_USER_VERIFIED | backup
  }

  private clientData(type: string, challenge: string, overrides: CeremonyOverrides): string {
    const json = JSON.stringify({ type, challenge: overrides.challenge ?? challenge, origin: overrides.origin ?? this.origin, crossOrigin: false })
    return Buffer.from(json).toString('base64url')
  }
}

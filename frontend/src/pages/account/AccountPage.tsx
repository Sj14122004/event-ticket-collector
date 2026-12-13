import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Logo } from '../../components/Logo'
import { PasskeyGlyph } from '../../components/PasskeyIcon'
import { useCurrentUser } from '../../components/currentUser'
import {
  AuthError,
  createPasskey,
  isPasskeySupported,
  listPasskeys,
  removePasskey,
  type SavedPasskey,
} from '../../services/authService'
import { ActionButton } from '../auth/components/ActionButton'

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const formatDate = (iso: string) => dateFormat.format(new Date(iso))

type Notice = { text: string; isError: boolean } | null

/** Account settings: who is logged in, and the passkeys saved to the account. */
export default function AccountPage() {
  const user = useCurrentUser()
  const supported = isPasskeySupported()
  const [passkeys, setPasskeys] = useState<SavedPasskey[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [adding, setAdding] = useState(false)
  const [notice, setNotice] = useState<Notice>(null)

  useEffect(() => {
    listPasskeys()
      .then(setPasskeys)
      .catch(() => setLoadFailed(true))
  }, [])

  async function handleAdd() {
    setAdding(true)
    setNotice(null)
    try {
      const passkey = await createPasskey()
      if (passkey) {
        setPasskeys((current) => [...(current ?? []), passkey])
        setNotice({ text: `Passkey saved: ${passkey.name}.`, isError: false })
      }
    } catch (error) {
      setNotice({ text: error instanceof AuthError ? error.message : 'The passkey wasn’t saved. Try again.', isError: true })
    } finally {
      setAdding(false)
    }
  }

  function handleRemoved(id: string, name: string) {
    setPasskeys((current) => current?.filter((passkey) => passkey.id !== id) ?? null)
    setNotice({ text: `Passkey removed: ${name}.`, isError: false })
  }

  return (
    <div className="auth-page min-h-screen bg-paper text-zinc-900">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-5 py-4">
          <Logo tone="dark" />
          <Link to="/dashboard" className="text-sm font-semibold text-zinc-700 underline-offset-4 hover:text-accent hover:underline">
            Back to dashboard
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-5 py-10">
        <h1 className="text-3xl font-bold tracking-tight">Account settings</h1>
        <p className="mt-2 text-zinc-600">
          Logged in as <strong className="font-semibold text-zinc-900">{user.name}</strong> ({user.email})
        </p>

        <section aria-labelledby="passkeys-heading" className="mt-10 rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent/10 text-accent">
              <PasskeyGlyph />
            </div>
            <div>
              <h2 id="passkeys-heading" className="text-xl font-bold">Passkeys</h2>
              <p className="mt-1 max-w-prose leading-relaxed text-zinc-600">
                Log in with your fingerprint, face or screen lock instead of a password. Each device or password manager you
                use can have its own passkey.
              </p>
            </div>
          </div>

          <div className="mt-6">
            {loadFailed ? (
              <p role="alert" className="text-accent-deep">Your passkeys couldn’t be loaded. Reload the page to try again.</p>
            ) : passkeys === null ? (
              <p className="text-zinc-500" aria-busy="true">Loading your passkeys…</p>
            ) : passkeys.length === 0 ? (
              <p className="rounded-lg bg-zinc-50 px-4 py-3 text-zinc-600">No passkeys yet. Add one to log in without a password.</p>
            ) : (
              <ul className="divide-y divide-zinc-200 border-y border-zinc-200">
                {passkeys.map((passkey) => (
                  <PasskeyRow key={passkey.id} passkey={passkey} onRemoved={handleRemoved} onError={(text) => setNotice({ text, isError: true })} />
                ))}
              </ul>
            )}
          </div>

          {notice && (
            <p role={notice.isError ? 'alert' : 'status'} className={`mt-4 text-sm ${notice.isError ? 'text-accent-deep' : 'text-zinc-700'}`}>
              {notice.text}
            </p>
          )}

          <div className="mt-6 sm:max-w-xs">
            <ActionButton type="button" loading={adding} disabled={!supported || loadFailed} onClick={handleAdd}>
              Add a passkey
            </ActionButton>
            {!supported && <p className="mt-2 text-sm text-zinc-600">This browser can’t create passkeys. Try a recent Chrome, Edge, Safari or Firefox.</p>}
          </div>
        </section>
      </main>
    </div>
  )
}

interface PasskeyRowProps {
  passkey: SavedPasskey
  onRemoved: (id: string, name: string) => void
  onError: (message: string) => void
}

/** One saved passkey. Removing asks for a second click, so a stray tap can't remove it. */
function PasskeyRow({ passkey, onRemoved, onError }: PasskeyRowProps) {
  const [confirming, setConfirming] = useState(false)
  const [removing, setRemoving] = useState(false)

  async function handleRemove() {
    setRemoving(true)
    try {
      await removePasskey(passkey.id)
      onRemoved(passkey.id, passkey.name)
    } catch (error) {
      // Already gone (removed in another tab): the list just catches up.
      if (error instanceof AuthError && error.code === 'NOT_FOUND') onRemoved(passkey.id, passkey.name)
      else onError(error instanceof AuthError ? error.message : 'The passkey wasn’t removed. Try again.')
      setRemoving(false)
      setConfirming(false)
    }
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 font-semibold">
          <span className="truncate">{passkey.name}</span>
          {passkey.synced && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">Synced</span>}
        </p>
        <p className="mt-0.5 text-sm text-zinc-500">
          Added {formatDate(passkey.createdAt)}. {passkey.lastUsedAt ? `Last used ${formatDate(passkey.lastUsedAt)}.` : 'Not used yet.'}
        </p>
      </div>
      {confirming ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={removing}
            onClick={handleRemove}
            className="h-9 rounded-lg bg-accent px-3 text-sm font-semibold text-white hover:bg-accent-deep disabled:opacity-70"
          >
            {removing ? 'Removing…' : 'Remove'}
          </button>
          <button
            type="button"
            disabled={removing}
            onClick={() => setConfirming(false)}
            className="h-9 rounded-lg border border-zinc-300 px-3 text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
          >
            Keep
          </button>
        </div>
      ) : (
        <button
          type="button"
          aria-label={`Remove passkey ${passkey.name}`}
          onClick={() => setConfirming(true)}
          className="h-9 rounded-lg border border-zinc-300 px-3 text-sm font-semibold text-zinc-800 hover:border-zinc-400 hover:bg-zinc-50"
        >
          Remove
        </button>
      )}
    </li>
  )
}

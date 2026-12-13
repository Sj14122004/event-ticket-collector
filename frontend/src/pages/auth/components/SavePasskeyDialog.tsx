import { useEffect, useRef, useState } from 'react'
import { PasskeyGlyph } from '../../../components/PasskeyIcon'
import { AuthError, createPasskey } from '../../../services/authService'
import { ActionButton } from './ActionButton'

interface SavePasskeyDialogProps {
  /** Called once the person has saved a passkey or chosen "Maybe later". */
  onDone: () => void
}

/**
 * Offered once, right after someone signs up with Google: save a passkey so next time they can
 * log in with their fingerprint, face or screen lock. Never required.
 */
export function SavePasskeyDialog({ onDone }: SavePasskeyDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  async function handleCreate() {
    setSaving(true)
    setMessage('')
    try {
      const passkey = await createPasskey()
      if (passkey) {
        onDone()
        return
      }
      setMessage('No passkey was saved. Try again, or choose Maybe later.')
    } catch (error) {
      setMessage(error instanceof AuthError ? error.message : 'The passkey wasn’t saved. Try again, or choose Maybe later.')
    }
    setSaving(false)
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="save-passkey-title"
      aria-describedby="save-passkey-body"
      // Escape means "not now", like the button.
      onCancel={(event) => {
        event.preventDefault()
        if (!saving) onDone()
      }}
      className="m-auto w-[calc(100%-2.5rem)] max-w-sm rounded-2xl bg-white p-7 text-center text-zinc-900 shadow-[0_40px_120px_-20px_rgba(0,0,0,0.85)] backdrop:bg-black/60"
    >
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-accent/10 text-accent">
        <PasskeyGlyph className="h-7 w-7" />
      </div>
      <h2 id="save-passkey-title" className="mt-5 text-xl font-bold">Save a passkey for faster and more secure login?</h2>
      <p id="save-passkey-body" className="mt-2 leading-relaxed text-zinc-600">
        Next time, log in with your fingerprint, face or screen lock. No password to remember.
      </p>
      {message && <p role="alert" className="mt-4 text-sm text-accent-deep">{message}</p>}
      <div className="mt-6 space-y-2.5">
        <ActionButton type="button" loading={saving} onClick={handleCreate}>Create Passkey</ActionButton>
        <ActionButton type="button" variant="secondary" disabled={saving} onClick={onDone}>Maybe Later</ActionButton>
      </div>
    </dialog>
  )
}

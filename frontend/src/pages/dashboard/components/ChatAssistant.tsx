import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { askAssistant, rupees, type AssistantReply } from '../../../services/api'
import { ChatIcon, CloseIcon, SendIcon } from './Icons'

type Message = { id: number; from: 'you' } & { text: string } | ({ id: number; from: 'assistant' } & AssistantReply)

const WELCOME: AssistantReply = {
  text: "Hi! I'm the Encore assistant. Ask me to find events, show your tickets, or explain offers, rewards and squad bills.",
  events: [],
  links: [],
  suggestions: ['Concerts this weekend', 'Show my tickets', 'Any discount codes?', 'How do I split the bill?'],
}

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

/** A floating "Ask Encore" button that opens a chat panel. Answers come from the app's own data. */
export function ChatAssistant() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [messages, setMessages] = useState<Message[]>([{ id: 0, from: 'assistant', ...WELCOME }])
  const nextId = useRef(1)
  const inputRef = useRef<HTMLInputElement>(null)
  const logRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, busy])

  function close() {
    setOpen(false)
    buttonRef.current?.focus()
  }

  async function send(text: string) {
    const message = text.trim()
    if (!message || busy) return
    setDraft('')
    setMessages((list) => [...list, { id: nextId.current++, from: 'you', text: message }])
    setBusy(true)
    try {
      const reply = await askAssistant(message)
      setMessages((list) => [...list, { id: nextId.current++, from: 'assistant', ...reply }])
    } catch {
      setMessages((list) => [
        ...list,
        { id: nextId.current++, from: 'assistant', text: "I couldn't reach Encore just now. Try again in a moment.", events: [], links: [], suggestions: [] },
      ])
    } finally {
      setBusy(false)
    }
  }

  function go(to: string) {
    setOpen(false)
    navigate(to)
  }

  const last = messages[messages.length - 1]
  const suggestions = !busy && last.from === 'assistant' ? last.suggestions : []

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        aria-controls="encore-assistant"
        className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-signal px-4 py-3 font-semibold text-white shadow-lg hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
      >
        {open ? <CloseIcon /> : <ChatIcon />}
        <span>{open ? 'Close' : 'Ask Encore'}</span>
      </button>

      {open && (
        <section
          id="encore-assistant"
          role="dialog"
          aria-label="Encore assistant"
          onKeyDown={(event) => event.key === 'Escape' && close()}
          className="fixed bottom-20 right-5 z-40 flex h-[min(560px,calc(100vh-7rem))] w-[min(380px,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-xl border border-line bg-stage text-ink shadow-2xl"
        >
          <header className="flex items-center justify-between border-b border-line px-4 py-3">
            <div>
              <p className="font-bold">Encore assistant</p>
              <p className="text-xs text-mute">Events, tickets, offers and how-tos</p>
            </div>
            <button type="button" onClick={close} aria-label="Close assistant" className="grid h-8 w-8 place-items-center rounded-lg text-mute hover:text-ink">
              <CloseIcon />
            </button>
          </header>

          <div ref={logRef} role="log" aria-live="polite" className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            {messages.map((message) =>
              message.from === 'you' ? (
                <p key={message.id} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-signal px-3.5 py-2 text-sm text-white">
                  {message.text}
                </p>
              ) : (
                <div key={message.id} className="max-w-[92%] space-y-2">
                  <p className="whitespace-pre-line rounded-2xl rounded-bl-sm border border-line bg-surface px-3.5 py-2 text-sm">{message.text}</p>
                  {message.events.length > 0 && (
                    <ul className="space-y-1.5">
                      {message.events.map((event) => (
                        <li key={event.id}>
                          <button
                            type="button"
                            onClick={() => go('/dashboard/discover')}
                            className="flex w-full items-center gap-3 rounded-lg border border-line bg-surface p-2 text-left hover:border-signal"
                          >
                            <img src={event.imageUrl} alt="" className="h-11 w-11 shrink-0 rounded-md object-cover" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold">{event.name}</span>
                              <span className="block truncate text-xs text-mute">
                                {when(event.startsAt)}, {event.venue}, {event.city}
                              </span>
                            </span>
                            <span className="shrink-0 text-xs font-semibold">{event.soldOut ? 'Sold out' : rupees(event.price)}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {message.links.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {message.links.map((link) => (
                        <button key={link.to} type="button" onClick={() => go(link.to)} className="text-sm font-semibold text-signal underline-offset-2 hover:underline">
                          {link.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ),
            )}
            {busy && <p className="w-fit rounded-2xl border border-line bg-surface px-3.5 py-2 text-sm text-mute">Looking that up…</p>}
          </div>

          {suggestions.length > 0 && (
            <div className="flex gap-2 overflow-x-auto px-4 pb-2">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => send(suggestion)}
                  className="shrink-0 rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-mute hover:border-signal hover:text-ink"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={(event: FormEvent) => {
              event.preventDefault()
              void send(draft)
            }}
            className="flex gap-2 border-t border-line p-3"
          >
            <label htmlFor="assistant-input" className="sr-only">
              Message
            </label>
            <input
              ref={inputRef}
              id="assistant-input"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={500}
              autoComplete="off"
              placeholder="Try: comedy shows in Mumbai under 800"
              className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-mute focus:border-signal focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !draft.trim()}
              aria-label="Send"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-signal text-white disabled:opacity-50"
            >
              <SendIcon />
            </button>
          </form>
        </section>
      )}
    </>
  )
}

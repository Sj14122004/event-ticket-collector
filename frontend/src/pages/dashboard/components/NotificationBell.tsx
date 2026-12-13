import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { listNotifications, markAllNotificationsRead, markNotificationRead, type AppNotification } from '../../../services/api'
import { useLoad } from '../useLoad'
import { Dropdown } from './Dropdown'
import { BellIcon } from './Icons'

const POLL_MS = 60_000
const timeFormat = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })

function ago(date: Date): string {
  const minutes = Math.round((date.getTime() - Date.now()) / 60_000)
  if (Math.abs(minutes) < 60) return timeFormat.format(minutes, 'minute')
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) return timeFormat.format(hours, 'hour')
  return timeFormat.format(Math.round(hours / 24), 'day')
}

/** The bell: bookings, splits, reminders and security notices, with an unread count. */
export function NotificationBell({ refreshKey }: { refreshKey: number }) {
  const navigate = useNavigate()
  const inbox = useLoad(listNotifications, String(refreshKey))
  const unread = inbox.data?.unreadCount ?? 0
  const { reload } = inbox

  useEffect(() => {
    const timer = setInterval(reload, POLL_MS)
    return () => clearInterval(timer)
  }, [reload])

  async function open(note: AppNotification, close: () => void) {
    close()
    if (!note.read) await markNotificationRead(note.id).catch(() => {})
    reload()
    if (note.link) navigate(note.link)
  }

  async function readAll() {
    await markAllNotificationsRead().catch(() => {})
    reload()
  }

  return (
    <Dropdown
      label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      button={
        <span className="relative grid h-10 w-10 place-items-center rounded-lg border border-line bg-surface text-zinc-300 hover:text-white">
          <BellIcon />
          {unread > 0 && (
            <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-signal px-1 text-[11px] font-bold text-white">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </span>
      }
    >
      {(close) => (
        <div>
          <div className="flex items-center justify-between px-3 py-2">
            <p className="font-bold text-white">Notifications</p>
            {unread > 0 && (
              <button type="button" onClick={readAll} className="text-xs font-semibold text-signal hover:underline">
                Mark all as read
              </button>
            )}
          </div>
          {inbox.data?.notifications.length ? (
            <ul className="max-h-96 overflow-y-auto">
              {inbox.data.notifications.map((note) => (
                <li key={note.id}>
                  <button type="button" onClick={() => open(note, close)} className="flex w-full gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-line/60">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${note.read ? 'bg-transparent' : 'bg-signal'}`} aria-hidden="true" />
                    <span className="min-w-0">
                      <span className={`block text-sm ${note.read ? 'text-zinc-300' : 'font-semibold text-white'}`}>
                        {note.kind === 'security' && <span className="mr-1 rounded bg-signal/15 px-1 text-[11px] font-bold text-signal">Security</span>}
                        {note.title}
                      </span>
                      <span className="block text-xs text-mute">{note.body}</span>
                      <span className="mt-0.5 block text-[11px] text-zinc-500">{ago(note.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-3 py-6 text-center text-sm text-mute">{inbox.error || 'You’re all caught up.'}</p>
          )}
        </div>
      )}
    </Dropdown>
  )
}

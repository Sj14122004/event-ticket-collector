export type NotificationKind = 'booking_confirmed' | 'booking_cancelled' | 'event_reminder' | 'split_joined' | 'split_full' | 'security'

export interface NewNotification {
  kind: NotificationKind
  title: string
  body: string
  /** A page in the app to open from the notification. */
  link?: string
}

/** Lets other modules put something in a user's bell without knowing how it's stored. */
export interface Notifier {
  /** Best effort: a failure is logged, never thrown, so it can't undo what already happened. */
  notify(userIds: string | string[], notification: NewNotification): Promise<void>
}

/** For services built without notifications (as in some tests). */
export const silentNotifier: Notifier = { notify: async () => {} }

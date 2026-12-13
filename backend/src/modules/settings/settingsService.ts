import type { Pool } from 'pg'
import { UnauthorizedError, ValidationError } from '../../shared/errors'
import type { PasswordHasher } from '../auth/passwordHasher'
import type { UserRepository } from '../auth/repositories'
import type { City, VenueRepository } from '../events/eventTypes'
import { silentNotifier, type Notifier } from '../notifications/notifier'

export const THEMES = ['dark', 'light', 'system'] as const
export type Theme = (typeof THEMES)[number]

export interface Settings {
  name: string
  email: string
  /** One of the cities with venues, or null until chosen. */
  city: string | null
  theme: Theme
  /** False for accounts that only sign in with Google, a magic link or a passkey. */
  hasPassword: boolean
}

export interface SettingsServiceDependencies {
  pool: Pool
  users: UserRepository
  venues: VenueRepository
  hasher: PasswordHasher
  notifier?: Notifier
}

/** Great-circle distance in km. */
function distanceKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const rad = (deg: number) => (deg * Math.PI) / 180
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(h))
}

/** The signed-in user's own settings. Every method acts on the given user id only. */
export class SettingsService {
  private readonly deps: SettingsServiceDependencies

  constructor(deps: SettingsServiceDependencies) {
    this.deps = deps
  }

  async get(userId: string): Promise<Settings> {
    const { rows } = await this.deps.pool.query<{ name: string; email: string; city: string | null; theme: Theme; has_password: boolean }>(
      'SELECT name, email, city, theme, password_hash IS NOT NULL AS has_password FROM users WHERE id = $1',
      [userId],
    )
    const row = rows[0]
    if (!row) throw new UnauthorizedError()
    return { name: row.name, email: row.email, city: row.city, theme: row.theme, hasPassword: row.has_password }
  }

  async updateProfile(userId: string, { name }: { name: string }): Promise<Settings> {
    await this.deps.pool.query('UPDATE users SET name = $2, updated_at = now() WHERE id = $1', [userId, name])
    return this.get(userId)
  }

  /** A city by name, or the city nearest the given point among those with upcoming events (any city if none has one). */
  async updateLocation(userId: string, place: { city: string } | { latitude: number; longitude: number }): Promise<Settings> {
    const city = 'city' in place ? this.matchCity(await this.deps.venues.cities(), place.city) : await this.nearestCityWithEvents(place)
    await this.deps.pool.query('UPDATE users SET city = $2, updated_at = now() WHERE id = $1', [userId, city.name])
    return this.get(userId)
  }

  async updateAppearance(userId: string, { theme }: { theme: Theme }): Promise<Settings> {
    await this.deps.pool.query('UPDATE users SET theme = $2, updated_at = now() WHERE id = $1', [userId, theme])
    return this.get(userId)
  }

  /** Needs the current password when there is one; an account without one can simply set it. */
  async changePassword(userId: string, { currentPassword, newPassword }: { currentPassword?: string; newPassword: string }): Promise<void> {
    const user = await this.deps.users.findById(userId)
    if (!user) throw new UnauthorizedError()
    if (user.passwordHash) {
      const correct = currentPassword ? await this.deps.hasher.verify(currentPassword, user.passwordHash) : false
      if (!correct) throw new ValidationError({ currentPassword: 'That isn’t your current password.' })
    }
    await this.deps.users.updatePassword(userId, await this.deps.hasher.hash(newPassword))
    await (this.deps.notifier ?? silentNotifier).notify(userId, {
      kind: 'security',
      title: user.passwordHash ? 'Your password was changed' : 'You set a password',
      body: 'If this wasn’t you, reset your password now from the sign-in page.',
      link: '/dashboard/settings',
    })
  }

  private matchCity(cities: City[], name: string): City {
    const city = cities.find((candidate) => candidate.name.toLowerCase() === name.trim().toLowerCase())
    if (!city) throw new ValidationError({ city: `Choose one of: ${cities.map((c) => c.name).join(', ')}.` })
    return city
  }

  private async nearestCityWithEvents(point: { latitude: number; longitude: number }): Promise<City> {
    const withEvents = await this.deps.venues.cities({ withUpcomingEvents: true })
    return this.nearestCity(withEvents.length > 0 ? withEvents : await this.deps.venues.cities(), point)
  }

  private nearestCity(cities: City[], point: { latitude: number; longitude: number }): City {
    const [nearest] = [...cities].sort((a, b) => distanceKm(point, a) - distanceKm(point, b))
    if (!nearest) throw new ValidationError({ city: 'There are no cities to choose from yet.' })
    return nearest
  }
}

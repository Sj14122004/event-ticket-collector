import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  changePassword,
  currentPosition,
  listCities,
  logOut,
  updateLocation,
  updateName,
  updateTheme,
  type ApiError,
  type Settings,
  type Theme,
} from '../../../services/api'
import { Field, fieldClass } from '../components/Dialog'
import { PillButton } from '../components/Panel'
import { useDashboard } from '../dashboardContext'
import { useLoad } from '../useLoad'

function Card({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <h3 className="font-bold text-white">{title}</h3>
      <p className="mt-0.5 text-sm text-mute">{description}</p>
      <div className="mt-4">{children}</div>
    </section>
  )
}

const THEMES: { value: Theme; label: string }[] = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'Match my device' },
]

/** Profile, location, appearance and security. */
export function SettingsSection() {
  const { settings } = useDashboard()
  if (settings.error) return <p role="alert" className="text-signal">{settings.error}</p>
  if (!settings.data) return <p className="text-mute">Loading settings…</p>
  return <SettingsForms settings={settings.data} onSaved={settings.setData} />
}

function SettingsForms({ settings, onSaved }: { settings: Settings; onSaved: (settings: Settings) => void }) {
  const { notify } = useDashboard()
  const navigate = useNavigate()
  const cities = useLoad(listCities)
  const [name, setName] = useState(settings.name)
  const [nameError, setNameError] = useState('')
  const [locating, setLocating] = useState(false)
  const [passwords, setPasswords] = useState({ current: '', next: '' })
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({})

  async function save(action: () => Promise<Settings>, message: string) {
    try {
      onSaved(await action())
      notify(message)
    } catch (error) {
      notify((error as Error).message)
    }
  }

  async function saveName(event: FormEvent) {
    event.preventDefault()
    setNameError('')
    try {
      onSaved(await updateName(name))
      notify('Name saved.')
    } catch (error) {
      setNameError((error as ApiError).fields?.name ?? (error as Error).message)
    }
  }

  async function useMyLocation() {
    setLocating(true)
    try {
      const saved = await updateLocation(await currentPosition())
      onSaved(saved)
      notify(`Location set to ${saved.city}, the nearest city with events.`)
    } catch (error) {
      notify((error as Error).message)
    } finally {
      setLocating(false)
    }
  }

  async function savePassword(event: FormEvent) {
    event.preventDefault()
    setPasswordErrors({})
    try {
      await changePassword(passwords.next, passwords.current)
      setPasswords({ current: '', next: '' })
      if (!settings.hasPassword) onSaved({ ...settings, hasPassword: true })
      notify(settings.hasPassword ? 'Password changed.' : 'Password set.')
    } catch (error) {
      const failure = error as ApiError
      setPasswordErrors(Object.keys(failure.fields ?? {}).length ? failure.fields : { form: failure.message })
    }
  }

  async function signOut() {
    await logOut().catch(() => {})
    navigate('/login', { replace: true })
  }

  return (
    <div className="max-w-2xl space-y-4">
      <h2 className="text-xl font-bold text-white">Settings</h2>

      <Card title="Profile" description={`Signed in as ${settings.email}.`}>
        <form onSubmit={saveName} className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1">
            <Field label="Name" error={nameError}>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className={fieldClass} />
            </Field>
          </div>
          <PillButton tone="red" type="submit" className="h-10" disabled={name.trim() === settings.name}>
            Save name
          </PillButton>
        </form>
      </Card>

      <Card title="Location" description="Discover and nearby venues start from this city.">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1">
            <Field label="City">
              <select
                value={settings.city ?? ''}
                onChange={(e) => e.target.value && save(() => updateLocation({ city: e.target.value }), `Location set to ${e.target.value}.`)}
                className={fieldClass}
              >
                <option value="">Choose a city</option>
                {cities.data?.map((city) => (
                  <option key={city.name} value={city.name}>
                    {city.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <PillButton className="h-10" onClick={useMyLocation} disabled={locating}>
            {locating ? 'Finding you…' : 'Use my location'}
          </PillButton>
        </div>
      </Card>

      <Card title="Appearance" description="Choose how Encore looks for you.">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Theme">
          {THEMES.map((theme) => (
            <button
              key={theme.value}
              type="button"
              role="radio"
              aria-checked={settings.theme === theme.value}
              onClick={() => save(() => updateTheme(theme.value), `${theme.label} theme on.`)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${settings.theme === theme.value ? 'bg-signal text-white' : 'border border-line text-mute hover:text-ink'}`}
            >
              {theme.label}
            </button>
          ))}
        </div>
      </Card>

      <Card title="Security" description="Your password, passkeys and this session. Security changes also show in the bell.">
        <form onSubmit={savePassword} className="grid gap-3 sm:grid-cols-2" noValidate>
          {settings.hasPassword && (
            <Field label="Current password" error={passwordErrors.currentPassword}>
              <input type="password" autoComplete="current-password" value={passwords.current} onChange={(e) => setPasswords({ ...passwords, current: e.target.value })} className={fieldClass} />
            </Field>
          )}
          <Field label={settings.hasPassword ? 'New password' : 'Set a password'} error={passwordErrors.newPassword}>
            <input type="password" autoComplete="new-password" value={passwords.next} onChange={(e) => setPasswords({ ...passwords, next: e.target.value })} className={fieldClass} />
          </Field>
          {passwordErrors.form && <p role="alert" className="text-sm font-semibold text-signal sm:col-span-2">{passwordErrors.form}</p>}
          <div className="sm:col-span-2">
            <PillButton tone="red" type="submit" disabled={!passwords.next}>
              {settings.hasPassword ? 'Change password' : 'Set password'}
            </PillButton>
          </div>
        </form>
        <div className="mt-5 flex flex-wrap gap-3 border-t border-line pt-4">
          <Link to="/account" className="inline-flex h-9 items-center rounded-lg border border-line bg-line/60 px-3.5 text-sm font-semibold text-ink hover:border-zinc-500">
            Manage passkeys
          </Link>
          <PillButton onClick={signOut}>Log out</PillButton>
        </div>
      </Card>
    </div>
  )
}

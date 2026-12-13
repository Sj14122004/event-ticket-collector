import { currentPosition, listCities, updateLocation } from '../../../services/api'
import { useDashboard } from '../dashboardContext'
import { useLoad } from '../useLoad'
import { Dropdown } from './Dropdown'
import { PinIcon } from './Icons'

/** The city chip in the top bar: pick a city, or use the browser's location. */
export function CityPicker() {
  const { settings, notify } = useDashboard()
  const cities = useLoad(listCities)
  const city = settings.data?.city

  async function choose(place: Parameters<typeof updateLocation>[0], close: () => void) {
    close()
    try {
      const saved = await updateLocation(place)
      settings.setData(saved)
      notify(`Showing events in ${saved.city}.`)
    } catch (error) {
      notify((error as Error).message)
    }
  }

  return (
    <Dropdown
      label={`Location: ${city ?? 'not set'}. Change it`}
      width="w-56"
      button={
        <span className="hidden items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink hover:border-zinc-500 lg:flex">
          <PinIcon className="h-4 w-4 text-mute" />
          {city ?? 'Set location'}
        </span>
      }
    >
      {(close) => (
        <ul className="text-sm">
          <li>
            <button
              type="button"
              onClick={async () => {
                try {
                  await choose(await currentPosition(), close)
                } catch (error) {
                  close()
                  notify((error as Error).message)
                }
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left font-semibold text-signal hover:bg-line/60"
            >
              <PinIcon className="h-4 w-4" />
              Use my location
            </button>
          </li>
          {cities.data?.map((c) => (
            <li key={c.name}>
              <button
                type="button"
                onClick={() => choose({ city: c.name }, close)}
                aria-current={c.name === city}
                className={`w-full rounded-lg px-3 py-2 text-left hover:bg-line/60 ${c.name === city ? 'font-semibold text-white' : 'text-zinc-300'}`}
              >
                {c.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dropdown>
  )
}

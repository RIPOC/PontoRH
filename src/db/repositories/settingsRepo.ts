import { db } from '../database'
import type { AppSettings } from '../../types/entities'
import { DEFAULT_SETTINGS } from '../../types/entities'

export const settingsRepo = {
  async get(): Promise<AppSettings> {
    const rows = await db.settings.toArray()
    const map: Record<string, string> = {}
    rows.forEach(r => { map[r.key] = r.value })

    const result = { ...DEFAULT_SETTINGS }
    for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof AppSettings)[]) {
      if (map[key] !== undefined) {
        try {
          ;(result as Record<string, unknown>)[key] = JSON.parse(map[key])
        } catch {
          // keep default
        }
      }
    }
    return result
  },

  async set(key: keyof AppSettings, value: unknown): Promise<void> {
    const existing = await db.settings.where('key').equals(key).first()
    const serialized = JSON.stringify(value)
    if (existing?.id) {
      await db.settings.update(existing.id, { value: serialized })
    } else {
      await db.settings.add({ key, value: serialized })
    }
  },

  async save(settings: AppSettings): Promise<void> {
    await db.transaction('rw', db.settings, async () => {
      await db.settings.clear()
      const entries = Object.entries(settings).map(([key, value]) => ({
        key,
        value: JSON.stringify(value),
      }))
      await db.settings.bulkAdd(entries)
    })
  },
}

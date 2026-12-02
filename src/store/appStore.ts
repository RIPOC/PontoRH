import { create } from 'zustand'
import type { AppSettings, ImportBatch, Company } from '../types/entities'
import { DEFAULT_SETTINGS } from '../types/entities'

interface AppState {
  settings: AppSettings
  companies: Company[]
  batches: ImportBatch[]
  activeBatchId: number | null
  alertCount: number
  isLoading: boolean
  error: string | null

  setSettings: (s: AppSettings) => void
  setCompanies: (c: Company[]) => void
  setBatches: (b: ImportBatch[]) => void
  setActiveBatchId: (id: number | null) => void
  setAlertCount: (n: number) => void
  setLoading: (v: boolean) => void
  setError: (e: string | null) => void
}

export const useAppStore = create<AppState>(set => ({
  settings: DEFAULT_SETTINGS,
  companies: [],
  batches: [],
  activeBatchId: null,
  alertCount: 0,
  isLoading: false,
  error: null,

  setSettings: s => set({ settings: s }),
  setCompanies: c => set({ companies: c }),
  setBatches: b => set({ batches: b }),
  setActiveBatchId: id => set({ activeBatchId: id }),
  setAlertCount: n => set({ alertCount: n }),
  setLoading: v => set({ isLoading: v }),
  setError: e => set({ error: e }),
}))

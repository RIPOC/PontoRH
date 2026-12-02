import type { Company } from '../types/entities'
import {
  Empresa,
  DEFAULT_COMPANY_MAXLAC,
  DEFAULT_COMPANY_ALUMITERMICA,
  DEFAULT_SETTINGS,
} from '../types/entities'
import { localDb, loadAll, backendKind } from './localData'

// No Electron os dados vivem num ficheiro SQLite; num separador de browser vivem
// em IndexedDB. O objeto `db` mantém a mesma forma nos dois casos, por isso o
// resto do código não muda.
export const db = localDb

let initPromise: Promise<void> | null = null

// Carrega os dados do backend ativo e semeia empresas/definições por defeito (idempotente).
//
// O StrictMode do React corre o efeito de arranque duas vezes em desenvolvimento.
// Sem partilhar a mesma promessa, as duas execuções concorrentes verificavam ambas
// "esta chave existe?" antes de qualquer uma inserir, e semeavam tudo em duplicado.
export function initDatabase(): Promise<void> {
  if (!initPromise) initPromise = runInit()
  return initPromise
}

async function runInit(): Promise<void> {
  if (backendKind() === 'indexeddb') {
    console.warn(
      '[PontoRH] A correr fora do Electron: os dados ficam em IndexedDB, neste browser. ' +
      'Para gravar no ficheiro .db partilhado, use "npm run electron:dev".',
    )
  }

  await loadAll()

  // Remover linhas de empresa duplicadas (rede de segurança para HMR/crash)
  const allCompanies = await db.companies.orderBy('id').toArray()
  const seenNomes = new Set<string>()
  for (const c of allCompanies) {
    if (seenNomes.has(c.nome) && c.id) {
      await db.companies.delete(c.id)
    } else {
      seenNomes.add(c.nome)
    }
  }

  // Adicionar empresas por defeito em falta
  const maxlac = await db.companies.where('nome').equals(Empresa.MaxLac).first()
  if (!maxlac) {
    await db.companies.add(DEFAULT_COMPANY_MAXLAC as Company)
  }
  const alumi = await db.companies.where('nome').equals(Empresa.Alumitermica).first()
  if (!alumi) {
    await db.companies.add(DEFAULT_COMPANY_ALUMITERMICA as Company)
  }

  // Remover definições duplicadas, mantendo a primeira de cada chave
  const allSettings = await db.settings.orderBy('id').toArray()
  const seenKeys = new Set<string>()
  for (const s of allSettings) {
    if (seenKeys.has(s.key) && s.id) {
      await db.settings.delete(s.id)
    } else {
      seenKeys.add(s.key)
    }
  }

  // Adicionar chaves de definições em falta
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    if (!seenKeys.has(key)) {
      await db.settings.add({ key, value: JSON.stringify(value) })
    }
  }
}

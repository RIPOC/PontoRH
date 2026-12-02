// Cálculos puros do banco de horas. O saldo é sempre a soma dos movimentos —
// não há saldo guardado em lado nenhum, por isso nunca dessincroniza.
import { TipoMovimentoBanco } from '../types/enums'
import type { BancoMovimento } from '../types/entities'

// Contributo assinado de um movimento para o saldo:
//   depósito  → +minutos   (horas guardadas)
//   levantamento → −minutos (horas usadas)
//   acerto    → +minutos    (minutos pode ser negativo para corrigir para baixo)
export function contributo(m: BancoMovimento): number {
  if (m.tipo === TipoMovimentoBanco.Levantamento) return -m.minutos
  return m.minutos // depósito e acerto entram com o seu sinal (acerto pode ser negativo)
}

/** Saldo total de um conjunto de movimentos (já filtrados por trabalhador). */
export function saldoTotal(movs: BancoMovimento[]): number {
  return movs.reduce((acc, m) => acc + contributo(m), 0)
}

/** Saldo imediatamente antes de uma data (movimentos com data < dataISO). */
export function saldoAntesDe(movs: BancoMovimento[], dataISO: string): number {
  return saldoTotal(movs.filter(m => m.data < dataISO))
}

/** Movimentos dentro de um período [inicio, fim] (datas ISO, inclusivo). */
export function movimentosNoPeriodo(
  movs: BancoMovimento[], inicio: string, fim: string,
): BancoMovimento[] {
  return movs.filter(m => m.data >= inicio && m.data <= fim)
}

export interface ResumoPeriodoBanco {
  saldoInicial: number
  entradas: number   // soma dos depósitos (e acertos positivos) no período
  saidas: number     // soma dos levantamentos (e acertos negativos) no período, em valor positivo
  saldoFinal: number
}

/** Resumo de um período: saldo inicial + entradas − saídas = saldo final. */
export function resumoPeriodo(
  movs: BancoMovimento[], inicio: string, fim: string,
): ResumoPeriodoBanco {
  const saldoInicial = saldoAntesDe(movs, inicio)
  let entradas = 0
  let saidas = 0
  for (const m of movimentosNoPeriodo(movs, inicio, fim)) {
    const c = contributo(m)
    if (c >= 0) entradas += c
    else saidas += -c
  }
  return { saldoInicial, entradas, saidas, saldoFinal: saldoInicial + entradas - saidas }
}

// ── Validade / caducidade ─────────────────────────────────────────────────────

/** Um depósito está caducado se tem validadeAte e já passou (hoje > validadeAte). */
export function estaCaducado(m: BancoMovimento, hojeISO: string): boolean {
  return m.tipo === TipoMovimentoBanco.Deposito && !!m.validadeAte && m.validadeAte < hojeISO
}

/** Minutos depositados que caducam dentro dos próximos `dias` (ainda não caducados). */
export function minutosACaducar(movs: BancoMovimento[], hojeISO: string, dias: number): number {
  const limite = addDias(hojeISO, dias)
  return movs
    .filter(m => m.tipo === TipoMovimentoBanco.Deposito && m.validadeAte
      && m.validadeAte >= hojeISO && m.validadeAte <= limite)
    .reduce((acc, m) => acc + m.minutos, 0)
}

/** Total já caducado (depósitos cuja validade passou). */
export function minutosCaducados(movs: BancoMovimento[], hojeISO: string): number {
  return movs.filter(m => estaCaducado(m, hojeISO)).reduce((acc, m) => acc + m.minutos, 0)
}

// ── Limites legais (avisos, não bloqueiam) ──────────────────────────────────────

// O "acréscimo" (horas a mais trabalhadas e guardadas) corresponde aos depósitos.
function depositos(movs: BancoMovimento[]): BancoMovimento[] {
  return movs.filter(m => m.tipo === TipoMovimentoBanco.Deposito)
}

/** Maior acréscimo depositado num único dia. */
export function maxAcrescimoDiario(movs: BancoMovimento[]): number {
  const porDia = new Map<string, number>()
  for (const m of depositos(movs)) porDia.set(m.data, (porDia.get(m.data) ?? 0) + m.minutos)
  return maxValor(porDia)
}

/** Maior acréscimo depositado numa semana (segunda a domingo). */
export function maxAcrescimoSemanal(movs: BancoMovimento[]): number {
  const porSemana = new Map<string, number>()
  for (const m of depositos(movs)) {
    const k = segundaFeiraDe(m.data)
    porSemana.set(k, (porSemana.get(k) ?? 0) + m.minutos)
  }
  return maxValor(porSemana)
}

/** Acréscimo depositado por ano civil (mapa ano → minutos). */
export function acrescimoPorAno(movs: BancoMovimento[]): Map<string, number> {
  const porAno = new Map<string, number>()
  for (const m of depositos(movs)) {
    const ano = m.data.slice(0, 4)
    porAno.set(ano, (porAno.get(ano) ?? 0) + m.minutos)
  }
  return porAno
}

/** Maior acréscimo anual (o ano com mais horas depositadas). */
export function maxAcrescimoAnual(movs: BancoMovimento[]): number {
  return maxValor(acrescimoPorAno(movs))
}

// ── Helpers de data (strings ISO "YYYY-MM-DD") ──────────────────────────────────

function maxValor(m: Map<string, number>): number {
  let max = 0
  for (const v of m.values()) if (v > max) max = v
  return max
}

export function hojeISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function pad(n: number): string { return String(n).padStart(2, '0') }

function addDias(dataISO: string, dias: number): string {
  const d = new Date(dataISO + 'T00:00:00')
  d.setDate(d.getDate() + dias)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Data ISO da segunda-feira da semana a que `dataISO` pertence. */
function segundaFeiraDe(dataISO: string): string {
  const d = new Date(dataISO + 'T00:00:00')
  const dow = (d.getDay() + 6) % 7 // 0 = segunda … 6 = domingo
  d.setDate(d.getDate() - dow)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Soma `meses` a uma data ISO (para calcular validade por defeito). */
export function addMeses(dataISO: string, meses: number): string {
  const d = new Date(dataISO + 'T00:00:00')
  d.setMonth(d.getMonth() + meses)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

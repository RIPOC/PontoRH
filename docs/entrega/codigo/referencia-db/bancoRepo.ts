import { db } from '../database'
import { TipoMovimentoBanco } from '../../types/enums'
import type { BancoMovimento, TimeRecord } from '../../types/entities'

type NovoMovimento = Omit<BancoMovimento, 'id' | 'dataRegisto'>

function agora(): string { return new Date().toISOString() }

export const bancoRepo = {
  /** Todos os movimentos de um trabalhador, por data. */
  async byEmployee(employeeId: number): Promise<BancoMovimento[]> {
    const todos = await db.bancoMovimentos.toArray()
    return todos
      .filter(m => m.employeeId === employeeId)
      .sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : (a.id ?? 0) - (b.id ?? 0)))
  },

  /** Cria um movimento (depósito/levantamento/acerto). */
  async criar(m: NovoMovimento): Promise<number> {
    return db.bancoMovimentos.add({ ...m, dataRegisto: agora() })
  },

  /** Anula (apaga) um movimento. */
  async anular(id: number): Promise<void> {
    await db.bancoMovimentos.delete(id)
  },

  /** Primeiro movimento de um certo tipo associado a um dia de picagem. */
  async porRecord(recordId: number, tipo: BancoMovimento['tipo']): Promise<BancoMovimento | undefined> {
    const todos = await db.bancoMovimentos.toArray()
    return todos.find(m => m.recordId === recordId && m.tipo === tipo)
  },

  /**
   * Depósito a partir de um dia de picagem: garante um único depósito ligado a esse
   * dia com `minutos`. `minutos <= 0` remove o depósito existente (undo).
   */
  async sincronizarDepositoPicagem(
    record: TimeRecord, minutos: number,
  ): Promise<void> {
    if (!record.id || !record.employeeId) return
    const existente = await this.porRecord(record.id, TipoMovimentoBanco.Deposito)
    if (minutos <= 0) {
      if (existente?.id) await db.bancoMovimentos.delete(existente.id)
      return
    }
    if (existente?.id) {
      await db.bancoMovimentos.update(existente.id, { minutos, data: record.data, batchId: record.batchId })
    } else {
      await this.criar({
        employeeId: record.employeeId,
        data: record.data,
        tipo: TipoMovimentoBanco.Deposito,
        minutos,
        recordId: record.id,
        batchId: record.batchId,
        origem: 'picagem-extra',
        descricao: 'Horas extra guardadas no banco',
      })
    }
  },

  /**
   * Levantamento ligado a um dia de folga/compensação: garante um único
   * levantamento com `minutos`. `minutos <= 0` remove-o.
   */
  async sincronizarLevantamentoCompensacao(
    record: TimeRecord, minutos: number,
  ): Promise<void> {
    if (!record.id || !record.employeeId) return
    const existente = await this.porRecord(record.id, TipoMovimentoBanco.Levantamento)
    if (minutos <= 0) {
      if (existente?.id) await db.bancoMovimentos.delete(existente.id)
      return
    }
    if (existente?.id) {
      await db.bancoMovimentos.update(existente.id, { minutos, data: record.data, batchId: record.batchId })
    } else {
      await this.criar({
        employeeId: record.employeeId,
        data: record.data,
        tipo: TipoMovimentoBanco.Levantamento,
        minutos,
        recordId: record.id,
        batchId: record.batchId,
        origem: 'compensacao',
        descricao: 'Folga paga pelo banco de horas',
      })
    }
  },

  /** Remove qualquer movimento ligado a um dia de picagem (ex.: ao apagar lotes). */
  async removerPorRecord(recordId: number): Promise<void> {
    const todos = await db.bancoMovimentos.toArray()
    const ids = todos.filter(m => m.recordId === recordId).map(m => m.id).filter((x): x is number => x != null)
    for (const id of ids) await db.bancoMovimentos.delete(id)
  },
}

import { db } from '../database'
import type { Employee } from '../../types/entities'
import { Empresa } from '../../types/enums'
import { associarPorNome } from '../../utils/nameMatch'

export const employeeRepo = {
  async getAll(): Promise<Employee[]> {
    return db.employees.orderBy('nome').toArray()
  },

  async getById(id: number): Promise<Employee | undefined> {
    return db.employees.get(id)
  },

  async getByNumero(numero: string): Promise<Employee | undefined> {
    return db.employees.where('numero').equals(numero).first()
  },

  async getByEmpresa(empresa: Empresa): Promise<Employee[]> {
    return db.employees.where('empresa').equals(empresa).sortBy('nome')
  },

  async getSemEmpresa(): Promise<Employee[]> {
    return db.employees.where('empresa').equals(Empresa.Desconhecida).sortBy('nome')
  },

  // Cria um trabalhador novo. Não verifica duplicados — quem chama é que o faz
  // (ver useEmployees.create), para poder devolver uma mensagem clara.
  async add(employee: Omit<Employee, 'id'>): Promise<number> {
    return db.employees.add(employee as Employee)
  },

  async upsertByNumero(employee: Omit<Employee, 'id'>): Promise<number> {
    // Sem número não há como ligar a um trabalhador pelo número. Procurar por
    // número vazio juntava TODOS os trabalhadores sem número no mesmo (o primeiro),
    // renomeando-o a cada um — e todas as picagens ficavam nele. Liga-se pelo nome,
    // só se for exactamente o mesmo; se não, cria-se um trabalhador novo.
    if (!employee.numero.trim()) {
      const todos = await db.employees.toArray()
      const igual = associarPorNome(employee.nome, todos)
      if (igual?.confianca === 'exato' && igual.employee.id != null) return igual.employee.id
      return db.employees.add(employee as Employee)
    }

    const existing = await db.employees.where('numero').equals(employee.numero).first()
    if (existing?.id) {
      // Preserve manual classifications and schedule config
      await db.employees.update(existing.id, {
        nome: employee.nome,
        departamento: employee.departamento,
        ultimaAtualizacao: employee.ultimaAtualizacao,
        // Only update empresa if still unknown
        ...(existing.empresa === Empresa.Desconhecida && { empresa: employee.empresa }),
      })
      return existing.id
    }
    return db.employees.add(employee as Employee)
  },

  async update(id: number, changes: Partial<Employee>): Promise<void> {
    await db.employees.update(id, {
      ...changes,
      ultimaAtualizacao: new Date().toISOString(),
    })
  },

  async delete(id: number): Promise<void> {
    await db.employees.delete(id)
  },

  // Elimina um trabalhador, mas só se não deixar nada para trás: sem picagens e
  // sem movimentos de banco de horas. Serve para limpar trabalhadores criados por
  // engano (ex.: por uma importação errada) depois de eliminar o lote.
  async deleteIfUnused(id: number): Promise<{ ok: true } | { ok: false; motivo: string }> {
    const registos = await db.timeRecords.where('employeeId').equals(id).count()
    if (registos > 0) return { ok: false, motivo: `Ainda tem ${registos} registo(s) de picagem.` }
    const banco = await db.bancoMovimentos.where('employeeId').equals(id).count()
    if (banco > 0) return { ok: false, motivo: `Ainda tem ${banco} movimento(s) no banco de horas.` }
    await db.alerts.where('employeeId').equals(id).delete()
    await db.employees.delete(id)
    return { ok: true }
  },

  async count(): Promise<number> {
    return db.employees.count()
  },
}

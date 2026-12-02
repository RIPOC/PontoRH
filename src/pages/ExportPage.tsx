import { useState, useRef } from 'react'
import { db } from '../db/database'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Download, Upload, Trash2, AlertTriangle, RefreshCw } from 'lucide-react'
import { calcularDia, extraEfetivo } from '../calc/timeCalc'
import { contributo, saldoTotal } from '../calc/bancoHoras'
import * as XLSX from 'xlsx'
import { minutesToHHMM, minutesToSignedHHMM, formatDatePT } from '../utils/timeUtils'
import { EstadoRegisto, TipoAlerta, TipoMovimentoBanco } from '../types/enums'
import type { TimeRecord, Employee, ImportBatch, Alert, BancoMovimento } from '../types/entities'

async function buildExcelExport(): Promise<XLSX.WorkBook> {
  const [records, employees, batches, alerts, editLogs, bancoMovs] = await Promise.all([
    db.timeRecords.toArray(),
    db.employees.toArray(),
    db.batches.toArray(),
    db.alerts.toArray(),
    db.editLogs.toArray(),
    db.bancoMovimentos.toArray(),
  ])

  const empMap = new Map<number, Employee>()
  employees.forEach(e => { if (e.id) empMap.set(e.id, e) })

  const batchMap = new Map<number, ImportBatch>()
  batches.forEach(b => { if (b.id) batchMap.set(b.id, b) })

  const wb = XLSX.utils.book_new()

  // ── Sheet 1: Resumo Global ─────────────────────────────────────────────────
  const globalData = [
    ['PontoRH — Resumo Global', '', '', new Date().toLocaleDateString('pt-PT')],
    [],
    ['Total registos', records.length],
    ['Total trabalhadores', employees.length],
    ['Total horas efetivas', minutesToHHMM(records.reduce((s, r) => s + r.efetivoCalculado, 0))],
    ['Total horas em falta', minutesToHHMM(records.reduce((s, r) => s + r.faltaCalculada, 0))],
    ['Total horas extra', minutesToHHMM(records.reduce((s, r) => s + extraEfetivo(r).total, 0))],
    ['Total 1ª hora extra', minutesToHHMM(records.reduce((s, r) => s + extraEfetivo(r).extra1, 0))],
    ['Total horas extra +1h', minutesToHHMM(records.reduce((s, r) => s + extraEfetivo(r).extra2, 0))],
    ['Dias com menos de 8h', records.filter(r => r.trabalhouMenosDe8h).length],
    ['Registos por rever', records.filter(r => r.estado === EstadoRegisto.PorRever).length],
    ['Conflitos', records.filter(r => r.hasConflict).length],
    ['Alertas ativos', alerts.filter(a => !a.resolvido).length],
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(globalData), 'Resumo Global')

  // ── Sheet 2: Resumo por Trabalhador ────────────────────────────────────────
  const grouped = new Map<number, TimeRecord[]>()
  for (const r of records) {
    if (!grouped.has(r.employeeId)) grouped.set(r.employeeId, [])
    grouped.get(r.employeeId)!.push(r)
  }

  const workerRows: unknown[][] = [
    ['Empresa', 'Nº', 'Nome', 'Departamento', 'Dias', 'Efetivo', 'Falta', 'Extra', '1ª H.Extra', 'Extra +1h', 'Dias<8h', 'Atrasos', 'Conflitos'],
  ]
  for (const [empId, recs] of grouped) {
    const emp = empMap.get(empId)
    if (!emp) continue
    workerRows.push([
      emp.empresa, emp.numero, emp.nome, emp.departamento,
      recs.length,
      minutesToHHMM(recs.reduce((s, r) => s + r.efetivoCalculado, 0)),
      minutesToHHMM(recs.reduce((s, r) => s + r.faltaCalculada, 0)),
      minutesToHHMM(recs.reduce((s, r) => s + extraEfetivo(r).total, 0)),
      minutesToHHMM(recs.reduce((s, r) => s + extraEfetivo(r).extra1, 0)),
      minutesToHHMM(recs.reduce((s, r) => s + extraEfetivo(r).extra2, 0)),
      recs.filter(r => r.trabalhouMenosDe8h).length,
      recs.filter(r => r.alertaAtraso).length,
      recs.filter(r => r.hasConflict).length,
    ])
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(workerRows), 'Resumo por Trabalhador')

  // ── Sheet 3: Detalhe Diário ────────────────────────────────────────────────
  const detailRows: unknown[][] = [
    ['Empresa', 'Nº', 'Nome', 'Data', 'Dia', 'Tipo Orig.', 'Tipo RH', 'E1', 'S1', 'E2', 'S2', 'E3', 'S3', 'E4', 'S4',
     'Efetivo', 'Falta', 'Extra', '1ª H.Extra', 'Extra+1h',
     'Atr.Manhã', 'Atr.Almoço', 'Pausa Manhã', 'Exc.Pausa',
     'Estado', 'Editado', 'Obs.RH'],
  ]
  for (const r of records) {
    const emp = empMap.get(r.employeeId)
    const { extra1, extra2, total: extraTotal } = extraEfetivo(r)
    detailRows.push([
      emp?.empresa, emp?.numero, emp?.nome,
      formatDatePT(r.data), r.diaSemana,
      r.tipoOriginal, r.tipoRH ?? '',
      r.E1, r.S1, r.E2, r.S2, r.E3, r.S3, r.E4, r.S4,
      minutesToHHMM(r.efetivoCalculado),
      minutesToHHMM(r.faltaCalculada),
      minutesToHHMM(extraTotal),
      minutesToHHMM(extra1),
      minutesToHHMM(extra2),
      r.atrasoManha > 0 ? minutesToHHMM(r.atrasoManha) : '',
      r.atrasoAlmoco > 0 ? minutesToHHMM(r.atrasoAlmoco) : '',
      r.pausaManhaReal > 0 ? minutesToHHMM(r.pausaManhaReal) : '',
      r.excessoPausaManha > 0 ? minutesToHHMM(r.excessoPausaManha) : '',
      r.estado, r.isEdited ? 'Sim' : 'Não', r.observacoesRH,
    ])
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(detailRows), 'Detalhe Diário')

  // ── Sheet 4: Alertas ──────────────────────────────────────────────────────
  const alertRows: unknown[][] = [
    ['Tipo', 'Descrição', 'Data', 'Severidade', 'Resolvido', 'Data/hora'],
  ]
  for (const a of alerts) {
    alertRows.push([
      a.tipo, a.descricao, a.data ?? '',
      a.severity, a.resolvido ? 'Sim' : 'Não',
      new Date(a.dataHora).toLocaleString('pt-PT'),
    ])
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(alertRows), 'Alertas')

  // ── Sheet 5: Alterações Manuais ────────────────────────────────────────────
  const editRows: unknown[][] = [
    ['Nome', 'Campo', 'Valor Anterior', 'Valor Novo', 'Motivo', 'Data/hora'],
  ]
  for (const log of editLogs) {
    const r = records.find(rec => rec.id === log.recordId)
    const emp = r ? empMap.get(r.employeeId) : undefined
    editRows.push([
      emp?.nome ?? '—', log.campo,
      log.valorAnterior, log.valorNovo,
      log.motivo, new Date(log.dataHora).toLocaleString('pt-PT'),
    ])
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(editRows), 'Alterações Manuais')

  // ── Sheet 6: Trabalhadores por Classificar ─────────────────────────────────
  const semEmpresa = employees.filter(e => e.empresa === 'Desconhecida')
  const classRows: unknown[][] = [
    ['Nº', 'Nome', 'Departamento', 'Horário por configurar'],
    ...semEmpresa.map(e => [e.numero, e.nome, e.departamento, e.horarioPorConfigurar ? 'Sim' : 'Não']),
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(classRows), 'Por Classificar')

  // ── Sheet 7: Banco de Horas ────────────────────────────────────────────────
  if (bancoMovs.length > 0) {
    const TIPO: Record<BancoMovimento['tipo'], string> = {
      [TipoMovimentoBanco.Deposito]: 'Depósito',
      [TipoMovimentoBanco.Levantamento]: 'Levantamento',
      [TipoMovimentoBanco.Acerto]: 'Acerto',
    }
    const bancoRows: unknown[][] = [['Banco de Horas — saldo por trabalhador'], []]
    bancoRows.push(['Empresa', 'Nº', 'Nome', 'Entradas', 'Saídas', 'Saldo'])
    const porEmp = new Map<number, BancoMovimento[]>()
    for (const m of bancoMovs) {
      if (!porEmp.has(m.employeeId)) porEmp.set(m.employeeId, [])
      porEmp.get(m.employeeId)!.push(m)
    }
    for (const [empId, movs] of porEmp) {
      const emp = empMap.get(empId)
      let entradas = 0, saidas = 0
      for (const m of movs) { const c = contributo(m); if (c >= 0) entradas += c; else saidas += -c }
      bancoRows.push([
        emp?.empresa ?? '—', emp?.numero ?? '', emp?.nome ?? `#${empId}`,
        minutesToHHMM(entradas), minutesToHHMM(saidas), minutesToSignedHHMM(saldoTotal(movs)),
      ])
    }
    bancoRows.push([], ['Movimentos'], [])
    bancoRows.push(['Data', 'Nome', 'Tipo', 'Horas', 'Origem', 'Descrição', 'Validade'])
    const movsOrd = ([...bancoMovs] as BancoMovimento[]).sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0))
    for (const m of movsOrd) {
      const emp = empMap.get(m.employeeId)
      const c = contributo(m)
      bancoRows.push([
        formatDatePT(m.data), emp?.nome ?? `#${m.employeeId}`, TIPO[m.tipo],
        `${c < 0 ? '−' : '+'}${minutesToHHMM(Math.abs(c))}`,
        m.origem ?? 'manual', m.descricao ?? '', m.validadeAte ? formatDatePT(m.validadeAte) : '',
      ])
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(bancoRows), 'Banco de Horas')
  }

  return wb
}

function getExportFilename(batches: ImportBatch[]): string {
  const dates = batches.flatMap(b => [b.periodoInicio, b.periodoFim]).filter(Boolean).sort()
  const from = dates[0] ?? new Date().toISOString().split('T')[0]
  const to = dates[dates.length - 1] ?? from
  return `Resumo_Picagens_${from}_a_${to}.xlsx`
}

export function ExportPage() {
  const [exporting, setExporting] = useState(false)
  const [backupMsg, setBackupMsg] = useState('')
  const [clearConfirm, setClearConfirm] = useState(false)
  const [recalcMsg, setRecalcMsg] = useState('')
  const [recalculating, setRecalculating] = useState(false)
  const restoreInputRef = useRef<HTMLInputElement>(null)

  const handleExportExcel = async () => {
    setExporting(true)
    try {
      const batches = await db.batches.toArray()
      const wb = await buildExcelExport()
      const filename = getExportFilename(batches)
      XLSX.writeFile(wb, filename)
    } finally {
      setExporting(false)
    }
  }

  const handleBackupJSON = async () => {
    const [records, employees, batches, alerts, editLogs, companies, settings] = await Promise.all([
      db.timeRecords.toArray(),
      db.employees.toArray(),
      db.batches.toArray(),
      db.alerts.toArray(),
      db.editLogs.toArray(),
      db.companies.toArray(),
      db.settings.toArray(),
    ])
    const data = { records, employees, batches, alerts, editLogs, companies, settings, exportedAt: new Date().toISOString() }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `PontoRH_backup_${new Date().toISOString().split('T')[0]}.json`
    a.click()
    URL.revokeObjectURL(url)
    setBackupMsg('Backup exportado com sucesso.')
  }

  const handleRestoreJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = async ev => {
      try {
        const data = JSON.parse(ev.target!.result as string)
        await db.transaction('rw',
          [db.timeRecords, db.employees, db.batches, db.alerts, db.editLogs, db.companies, db.settings],
          async () => {
            if (data.companies?.length) { await db.companies.clear(); await db.companies.bulkAdd(data.companies) }
            if (data.settings?.length) { await db.settings.clear(); await db.settings.bulkAdd(data.settings) }
            if (data.employees?.length) { await db.employees.clear(); await db.employees.bulkAdd(data.employees) }
            if (data.batches?.length) { await db.batches.clear(); await db.batches.bulkAdd(data.batches) }
            if (data.records?.length) { await db.timeRecords.clear(); await db.timeRecords.bulkAdd(data.records) }
            if (data.alerts?.length) { await db.alerts.clear(); await db.alerts.bulkAdd(data.alerts) }
            if (data.editLogs?.length) { await db.editLogs.clear(); await db.editLogs.bulkAdd(data.editLogs) }
          }
        )
        setBackupMsg('Backup restaurado com sucesso. Recarregue a página.')
      } catch (err) {
        console.error('[Restauro] erro:', err)
        setBackupMsg('Erro ao restaurar backup: ' + (err instanceof Error ? err.message : String(err)))
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  // Reaplica o cálculo a todos os registos usando o horário actual de cada
  // trabalhador. Não altera horários nem classificações manuais: só reescreve os
  // campos calculados, para que alterações às regras cheguem a dados já importados.
  const handleRecalcAll = async () => {
    setRecalculating(true)
    setRecalcMsg('')
    try {
      const [employees, records, alertasPicagemImpar] = await Promise.all([
        db.employees.toArray(),
        db.timeRecords.toArray(),
        db.alerts.where('tipo').equals(TipoAlerta.PicagemImpar).toArray(),
      ])
      const empMap = new Map<number, Employee>()
      employees.forEach(e => { if (e.id) empMap.set(e.id, e) })

      // Já alertado (resolvido ou não) — evita duplicar o aviso a cada recálculo
      const jaAlertado = new Set(alertasPicagemImpar.map(a => `${a.employeeId}|${a.data}`))
      const novosAlertas: Array<Omit<Alert, 'id'>> = []
      const agora = new Date().toISOString()

      const alteracoes: Array<{ id: number; changes: Partial<TimeRecord> }> = []
      let semTrabalhador = 0

      for (const r of records) {
        const emp = r.employeeId ? empMap.get(r.employeeId) : undefined
        if (!r.id) continue
        if (!emp) { semTrabalhador++; continue }
        const calc = calcularDia(
          { E1: r.E1, S1: r.S1, E2: r.E2, S2: r.S2, E3: r.E3, S3: r.S3, E4: r.E4, S4: r.S4 },
          {
            horasNormaisDia: emp.horasNormaisDia,
            horarioEntradaPrevisto: emp.horarioEntradaPrevisto,
            horarioSaidaPrevisto: emp.horarioSaidaPrevisto,
            duracaoAlmocoPrevistaMin: emp.duracaoAlmocoPrevistaMin,
            horarioInicioAlmocoPrevisto: emp.horarioInicioAlmocoPrevisto,
            horarioFimAlmocoPrevisto: emp.horarioFimAlmocoPrevisto,
            toleranciaEntradaMin: emp.toleranciaEntradaMin,
            toleranciaRegressoAlmocoMin: emp.toleranciaRegressoAlmocoMin,
            pausaManhaPermitidaMin: emp.pausaManhaPermitidaMin,
            limiarExtraMin: emp.limiarExtraMin,
          },
          r.efetivoImportado,
        )
        alteracoes.push({ id: r.id, changes: calc })

        if (calc.picagemIncompleta) {
          const chave = `${r.employeeId}|${r.data}`
          if (!jaAlertado.has(chave)) {
            jaAlertado.add(chave)
            novosAlertas.push({
              tipo: TipoAlerta.PicagemImpar,
              employeeId: r.employeeId,
              batchId: r.batchId,
              descricao: `Picagem incompleta (falta uma entrada ou saída): ${emp.nome} — ${r.data}`,
              data: r.data,
              severity: 'warning',
              resolvido: false,
              dataHora: agora,
            })
          }
        }
      }

      const n = await db.timeRecords.bulkUpdate(alteracoes)
      if (novosAlertas.length > 0) await db.alerts.bulkAdd(novosAlertas)

      setRecalcMsg(
        `${n} registo(s) recalculados.` +
        (novosAlertas.length > 0 ? ` ${novosAlertas.length} dia(s) com picagem incompleta marcado(s) para rever.` : '') +
        (semTrabalhador > 0 ? ` ${semTrabalhador} ignorado(s) por não terem trabalhador associado.` : ''),
      )
    } catch (e) {
      setRecalcMsg('Erro ao recalcular: ' + (e instanceof Error ? e.message : String(e)))
    } finally {
      setRecalculating(false)
    }
  }

  const handleClearAll = async () => {
    await db.transaction('rw',
      [db.timeRecords, db.employees, db.batches, db.alerts, db.editLogs],
      async () => {
        await db.timeRecords.clear()
        await db.employees.clear()
        await db.batches.clear()
        await db.alerts.clear()
        await db.editLogs.clear()
      }
    )
    setClearConfirm(false)
    setBackupMsg('Todos os dados foram removidos.')
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Exportar</h1>
        <p className="text-gray-500 text-sm mt-0.5">Exportação para RH e gestão de dados locais</p>
      </div>

      <Card className="space-y-4">
        <h3 className="text-sm font-semibold text-gray-700">Exportar para Excel (RH)</h3>
        <p className="text-xs text-gray-500">
          Gera um ficheiro Excel com até 7 folhas: Resumo Global, Resumo por Trabalhador,
          Detalhe Diário, Alertas, Alterações Manuais, Por Classificar e Banco de Horas
          (esta última só quando existem movimentos).
        </p>
        <Button
          variant="primary"
          onClick={handleExportExcel}
          loading={exporting}
          icon={<Download />}
        >
          Exportar Resumo_Picagens.xlsx
        </Button>
      </Card>

      <Card className="space-y-4">
        <h3 className="text-sm font-semibold text-gray-700">Backup e restauro</h3>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" icon={<Download />} onClick={handleBackupJSON}>
            Exportar backup JSON
          </Button>
          <input
            ref={restoreInputRef}
            type="file"
            accept=".json"
            onChange={handleRestoreJSON}
            className="hidden"
          />
          <Button
            variant="secondary"
            icon={<Upload />}
            onClick={() => restoreInputRef.current?.click()}
          >
            Restaurar backup JSON
          </Button>
        </div>
        {backupMsg && (
          <p className="text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2">{backupMsg}</p>
        )}
      </Card>

      <Card className="space-y-4">
        <h3 className="text-sm font-semibold text-gray-700">Recalcular registos</h3>
        <p className="text-xs text-gray-500">
          Reaplica as regras de cálculo (efetivo, falta, extra, atrasos e pausas) a todas as
          picagens já importadas, usando o horário actual de cada trabalhador. Não altera
          horários, classificações nem valores introduzidos à mão.
        </p>
        <Button
          variant="secondary"
          icon={<RefreshCw />}
          onClick={handleRecalcAll}
          loading={recalculating}
        >
          Recalcular todos os registos
        </Button>
        {recalcMsg && (
          <p className="text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2">{recalcMsg}</p>
        )}
      </Card>

      <Card className="space-y-4 border-red-200">
        <h3 className="text-sm font-semibold text-red-700">Limpar dados</h3>
        <p className="text-xs text-gray-500">
          Remove permanentemente todos os registos de picagem, trabalhadores, lotes e alertas.
          As configurações de empresa são mantidas.
        </p>
        {clearConfirm ? (
          <div className="flex gap-3 items-center">
            <AlertTriangle className="w-5 h-5 text-red-500 shrink-0" />
            <span className="text-sm text-red-700 font-medium">Tem a certeza? Esta acção é irreversível.</span>
            <Button variant="danger" size="sm" onClick={handleClearAll}>Confirmar</Button>
            <Button variant="secondary" size="sm" onClick={() => setClearConfirm(false)}>Cancelar</Button>
          </div>
        ) : (
          <Button variant="danger" icon={<Trash2 />} onClick={() => setClearConfirm(true)}>
            Limpar todos os dados
          </Button>
        )}
      </Card>
    </div>
  )
}

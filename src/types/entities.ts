export * from './enums'
import { Empresa, TipoRH, EstadoRegisto, TipoAlerta, ClassificacaoFalta, TipoMovimentoBanco } from './enums'

// ─── Company ─────────────────────────────────────────────────────────────────

export interface Company {
  id?: number
  nome: Empresa
  horasNormaisDia: number           // minutos, default 480
  pausaManhaPermitidaMin: number    // minutos, default 15
  toleranciaEntradaMin: number      // minutos, default 5
  toleranciaRegressoAlmocoMin: number // minutos, default 5
  limiarExtraMin: number            // minutos após 8h para contar extra, default 15
  horarioEntradaPadrao: string      // "HH:MM"
  horarioSaidaPadrao: string        // "HH:MM"
  duracaoAlmocoPadraoMin: number    // minutos, default 60
  horarioInicioAlmocoPadrao?: string // "HH:MM"
  horarioFimAlmocoPadrao?: string   // "HH:MM"
}

// ─── ImportBatch ─────────────────────────────────────────────────────────────

export interface ImportBatch {
  id?: number
  empresa: Empresa
  periodoInicio: string   // ISO date "YYYY-MM-DD"
  periodoFim: string      // ISO date "YYYY-MM-DD"
  nomeFicheiro: string
  dataImportacao: string  // ISO datetime
  totalRegistos: number
  totalTrabalhadores: number
  totalConflitos: number
  totalDuplicadosRemovidos: number
  observacoes?: string
}

// ─── Employee ─────────────────────────────────────────────────────────────────

export interface Employee {
  id?: number
  numero: string
  nome: string
  empresa: Empresa
  departamento: string
  ativo: boolean
  comercial?: boolean               // serviço externo: classifica faltas como "Comercial" por defeito
  bancoHoras?: boolean              // usa banco de horas (mostra coluna/saldo e ativa avisos)
  horarioPorConfigurar: boolean
  // Horário individual
  horasNormaisDia: number           // minutos, herda da empresa se não definido
  horarioEntradaPrevisto: string    // "HH:MM"
  horarioSaidaPrevisto: string      // "HH:MM"
  duracaoAlmocoPrevistaMin: number  // minutos
  horarioInicioAlmocoPrevisto?: string
  horarioFimAlmocoPrevisto?: string
  toleranciaEntradaMin: number      // minutos
  toleranciaRegressoAlmocoMin: number
  pausaManhaPermitidaMin: number
  limiarExtraMin: number            // minutos após 8h para contar extra
  observacoes?: string
  // Metadata
  primeiraVezVisto: string         // ISO date, data do primeiro registo importado
  ultimaAtualizacao: string        // ISO datetime
}

// ─── TimeRecord ───────────────────────────────────────────────────────────────

export interface TimeRecord {
  id?: number
  batchId: number
  employeeId: number
  // Identificação
  data: string            // ISO date "YYYY-MM-DD"
  diaSemana: string       // "Segunda", "Terça", etc.
  // Tipos
  tipoOriginal: string    // valor bruto do ficheiro
  tipoRH: TipoRH | null  // classificação manual RH
  // Picagens brutas (strings "HH:MM" ou vazio)
  E1: string; S1: string
  E2: string; S2: string
  E3: string; S3: string
  E4: string; S4: string
  // Durações importadas (minutos)
  ausenciaImportada: number
  faltaImportada: number
  efetivoImportado: number
  extraImportado: number
  justificacaoOriginal: string
  classificacaoFalta?: ClassificacaoFalta  // classificação manual da falta; undefined = NaoAplicavel
  feriasMeioDia?: boolean  // férias de meio dia (conta metade de horasNormaisDia em vez do dia completo)
  manual?: boolean         // dia aberto à mão (não veio do ficheiro de picagens), ex.: máquina sem registos
  faltaManualMin?: number  // tempo de falta introduzido manualmente (minutos); sobrepõe-se a faltaCalculada
  extra1ManualMin?: number  // 1ª hora de extra introduzida à mão (minutos); sobrepõe-se a extraPrimeiraHora. 0 = ignorar
  extra2ManualMin?: number  // extra além da 1ª hora introduzido à mão (minutos); sobrepõe-se a extraRestantesHoras. 0 = ignorar
  // Durações calculadas pela aplicação (minutos)
  efetivoCalculado: number
  faltaCalculada: number
  extraCalculado: number           // total de extra
  extraPrimeiraHora: number        // primeiros 60 min de extra
  extraRestantesHoras: number      // extra acima de 60 min
  // Atrasos (minutos)
  atrasoManha: number
  atrasoAlmoco: number
  atrasoTotal: number
  // Pausa manhã (minutos)
  pausaManhaReal: number
  excessoPausaManha: number
  // Almoço: duração real usada, só para controlo — nunca desconta do efetivo
  almocoReal: number
  // Número ímpar de picagens nesse dia — falta uma entrada ou saída, o dia
  // precisa de revisão manual porque efetivo e almoço ficam por confirmar
  picagemIncompleta: boolean
  // Horário previsto (copiado do employee no momento do cálculo)
  horasNormaisDia: number
  horarioEntradaPrevisto: string
  horarioSaidaPrevisto: string
  duracaoAlmocoPrevistaMin: number
  limiarExtraMin: number
  // Flags e estado
  estado: EstadoRegisto
  isEdited: boolean
  hasConflict: boolean
  trabalhouMenosDe8h: boolean
  requerJustificacao: boolean
  alertaAtraso: boolean
  alertaPausa: boolean
  alertaMenosHoras: boolean
  validadoRH: boolean
  divergenciaEfetivo: boolean
  // Observações
  observacoesRH: string
  // Dados brutos preservados
  rawData: string        // JSON serializado da linha original
}

// ─── EditLog ──────────────────────────────────────────────────────────────────

export interface EditLog {
  id?: number
  recordId: number
  campo: string
  valorAnterior: string
  valorNovo: string
  dataHora: string       // ISO datetime
  utilizadorLocal: string
  motivo: string
}

// ─── BancoMovimento (banco de horas) ───────────────────────────────────────────

// Um lançamento no "extrato" de horas de um trabalhador. O saldo é sempre a soma
// dos movimentos (não se guarda saldo em lado nenhum, para não dessincronizar).
//   Depósito (+): horas que o trabalhador fez a mais e pediu para guardar.
//   Levantamento (−): horas do banco que o trabalhador usou (folga, meia jornada…).
//   Acerto (±): correção manual do RH (migração de saldo antigo, engano…).
export interface BancoMovimento {
  id?: number
  employeeId: number
  data: string                 // ISO "YYYY-MM-DD" — dia a que o movimento respeita
  tipo: TipoMovimentoBanco
  minutos: number              // positivo p/ depósito/levantamento; no acerto pode ser negativo
  recordId?: number            // dia de picagem associado (origem do depósito / dia de folga)
  batchId?: number             // lote/período em que foi lançado (para relatórios)
  origem?: string              // 'picagem-extra' | 'compensacao' | 'manual' | 'dh-extra'
  descricao?: string           // nota livre ("pedido do trabalhador", "folga tarde"…)
  dataRegisto: string          // ISO datetime — quando o RH o registou
  validadeAte?: string         // ISO date — opcional: depósito caduca nesta data
}

// ─── Alert ────────────────────────────────────────────────────────────────────

export interface Alert {
  id?: number
  tipo: TipoAlerta
  recordId?: number
  employeeId?: number
  batchId?: number
  descricao: string
  data?: string
  severity: 'info' | 'warning' | 'error'
  resolvido: boolean
  dataHora: string
}

// ─── Settings ─────────────────────────────────────────────────────────────────

export interface Settings {
  id?: number
  key: string
  value: string
}

export interface AppSettings {
  periodoInicioDia: number        // dia do mês de início do período, default 26
  periodoFimDia: number           // dia do mês de fim do período, default 25
  horasNormaisDiaDefault: number  // minutos, default 480
  pausaManhaPermitidaDefault: number // minutos, default 15
  toleranciaEntradaDefault: number   // minutos, default 5
  toleranciaRegressoAlmocoDefault: number // minutos, default 5
  limiarExtraDefault: number      // minutos após 8h para contar extra, default 15
  limiteAlertaExtraMin: number    // minutos, alerta se extra > este valor, default 120
  feriados: string[]              // ISO dates
  tiposRHPersonalizados: string[]
  // Banco de horas (avisos; não bloqueiam) — defaults do regime grupal (2h/50h/150h)
  bancoTetoDiarioMin: number      // acréscimo máx. por dia, default 120 (2h)
  bancoTetoSemanalMin: number     // acréscimo máx. por semana, default 3000 (50h)
  bancoTetoAnualMin: number       // acréscimo máx. por ano, default 9000 (150h)
  bancoValidadeMeses: number      // meses até um depósito caducar; 0 = sem validade, default 0
  versao: string
}

export const DEFAULT_SETTINGS: AppSettings = {
  periodoInicioDia: 26,
  periodoFimDia: 25,
  horasNormaisDiaDefault: 480,
  pausaManhaPermitidaDefault: 15,
  toleranciaEntradaDefault: 5,
  toleranciaRegressoAlmocoDefault: 5,
  limiarExtraDefault: 15,
  limiteAlertaExtraMin: 120,
  feriados: [],
  tiposRHPersonalizados: [],
  bancoTetoDiarioMin: 120,
  bancoTetoSemanalMin: 3000,
  bancoTetoAnualMin: 9000,
  bancoValidadeMeses: 0,
  versao: '1.0.0',
}

export const DEFAULT_COMPANY_MAXLAC: Omit<Company, 'id'> = {
  nome: Empresa.MaxLac,
  horasNormaisDia: 480,
  pausaManhaPermitidaMin: 15,
  toleranciaEntradaMin: 5,
  toleranciaRegressoAlmocoMin: 5,
  limiarExtraMin: 15,
  // Corrigido de '08:00' para '08:30' (2026-08-28): a entrada real da maioria
  // dos trabalhadores da MaxLac agrupa-se de forma consistente às 08:26–08:32,
  // não às 08:00 — o valor antigo gerava atrasos falsos em todos eles.
  horarioEntradaPadrao: '08:30',
  horarioSaidaPadrao: '17:00',
  duracaoAlmocoPadraoMin: 60,
  horarioInicioAlmocoPadrao: '12:00',
  horarioFimAlmocoPadrao: '13:00',
}

export const DEFAULT_COMPANY_ALUMITERMICA: Omit<Company, 'id'> = {
  nome: Empresa.Alumitermica,
  horasNormaisDia: 480,
  pausaManhaPermitidaMin: 15,
  toleranciaEntradaMin: 5,
  toleranciaRegressoAlmocoMin: 5,
  limiarExtraMin: 15,
  horarioEntradaPadrao: '08:30',
  horarioSaidaPadrao: '17:30',
  duracaoAlmocoPadraoMin: 60,
  horarioInicioAlmocoPadrao: '12:30',
  horarioFimAlmocoPadrao: '13:30',
}

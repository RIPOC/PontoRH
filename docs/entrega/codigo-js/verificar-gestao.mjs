// Testes das regras de gestão (gestao/regrasGestao.js). Os valores esperados foram
// calculados À MÃO a partir das regras, não gerados pelo próprio código.
// Uso:  node codigo-js/verificar-gestao.mjs        (a partir da pasta docs/entrega)
import {
  ehDiaNaoUtil, classificacaoEfetiva, faltaMostrada, minutosParaPainel, totaisPicagens,
  dividirDepositoExtra, planearAbertura, resumoMensal, criarDiaEmBranco,
} from './gestao/regrasGestao.js'

let falhas = 0
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b)
function t(nome, obtido, esperado) {
  if (!igual(obtido, esperado)) {
    falhas++
    console.log('FALHA', nome, '\n   obtido  :', JSON.stringify(obtido), '\n   esperado:', JSON.stringify(esperado))
  } else console.log('OK   ', nome)
}

const DIAS = {
  '2026-11-02': 'Segunda', '2026-11-03': 'Terça', '2026-11-04': 'Quarta', '2026-11-05': 'Quinta',
  '2026-11-06': 'Sexta', '2026-11-07': 'Sábado', '2026-11-08': 'Domingo', '2026-11-30': 'Segunda',
}
const rec = (data, o = {}) => ({
  employeeId: 1, batchId: 1, data, diaSemana: DIAS[data], tipoOriginal: '', tipoRH: null,
  horasNormaisDia: 480, efetivoCalculado: 480, faltaCalculada: 0, extraPrimeiraHora: 0, extraRestantesHoras: 0, ...o,
})
const ana = { id: 1, nome: 'Ana', empresa: 'MaxLac', ativo: true, comercial: false }
const comercial = { id: 2, nome: 'Carlos', empresa: 'MaxLac', ativo: true, comercial: true }
const F = []

// ── Classificação efetiva e falta mostrada ─────────────────────────────────────
t('útil com falta → injustificada', classificacaoEfetiva(rec('2026-11-04', { faltaCalculada: 100 }), ana, F), 'injustificada')
t('útil sem falta → não aplicável', classificacaoEfetiva(rec('2026-11-04'), ana, F), 'nao_aplicavel')
t('comercial → comercial e falta 0', [
  classificacaoEfetiva(rec('2026-11-04', { faltaCalculada: 480 }), comercial, F),
  faltaMostrada(rec('2026-11-04', { faltaCalculada: 480 }), comercial, F),
], ['comercial', 0])
t('sábado → não aplicável, falta 0', [
  classificacaoEfetiva(rec('2026-11-07', { faltaCalculada: 480 }), ana, F),
  faltaMostrada(rec('2026-11-07', { faltaCalculada: 480 }), ana, F),
], ['nao_aplicavel', 0])
t('feriado das definições é dia não útil', [
  ehDiaNaoUtil(rec('2026-11-03'), ['2026-11-03']), ehDiaNaoUtil(rec('2026-11-03'), []),
], [true, false])
t('tipo original "folga" é dia não útil', ehDiaNaoUtil(rec('2026-11-04', { tipoOriginal: 'Folga' }), F), true)
t('férias por tipo original', classificacaoEfetiva(rec('2026-11-04', { tipoOriginal: 'Férias', faltaCalculada: 480 }), ana, F), 'ferias')
t('falta manual sobrepõe-se à calculada',
  faltaMostrada(rec('2026-11-05', { classificacaoFalta: 'justificada_paga', faltaManualMin: 120, faltaCalculada: 480 }), ana, F), 120)
t('compensação: falta 0, painel = folga paga pelo banco', [
  faltaMostrada(rec('2026-11-05', { classificacaoFalta: 'compensacao', efetivoCalculado: 300, faltaCalculada: 180 }), ana, F),
  minutosParaPainel(rec('2026-11-05', { classificacaoFalta: 'compensacao', efetivoCalculado: 300, faltaCalculada: 180 }), ana, F),
], [0, 180])
t('painel: férias meio dia = 240',
  minutosParaPainel(rec('2026-11-05', { classificacaoFalta: 'ferias', feriasMeioDia: true }), ana, F), 240)

// ── Totais das Picagens com D.H. Extra ─────────────────────────────────────────
const empPorId = new Map([[1, ana]])
t('totais: D.H.Extra desconta do extra 2 (fica negativo)',
  totaisPicagens([
    rec('2026-11-04', { faltaCalculada: 60 }),
    rec('2026-11-05', { classificacaoFalta: 'dh_extra', faltaCalculada: 120 }),
    rec('2026-11-06', { extraPrimeiraHora: 60, extraRestantesHoras: 90 }),
  ], empPorId, F),
  { falta: 60, extra1: 60, extra2: -30, dhExtraFalta: 120 })

// ── Depósito de extra no banco ─────────────────────────────────────────────────
t('depósito 70 de (60+40): tira os 40 do extra2 e 30 do extra1', dividirDepositoExtra(60, 40, 70), { extra1Manual: 30, extra2Manual: 0, deposito: 70 })
t('depósito 30 de (60+40): só mexe no extra2', dividirDepositoExtra(60, 40, 30), { extra1Manual: 60, extra2Manual: 10, deposito: 30 })
t('depósito acima do extra é limitado ao extra', dividirDepositoExtra(60, 40, 500), { extra1Manual: 0, extra2Manual: 0, deposito: 100 })
t('depósito só com extra1', dividirDepositoExtra(60, 0, 45), { extra1Manual: 15, extra2Manual: 0, deposito: 45 })

// ── Abrir dias ─────────────────────────────────────────────────────────────────
t('abrir dias 26–30/11, sem sáb./dom., já existe o dia 27',
  planearAbertura(new Set(['2026-11-27']), '2026-11-26', '2026-11-30', true, true),
  { aAbrir: ['2026-11-26', '2026-11-30'], jaExistiam: 1, fimDeSemanaIgnorado: 2 })
t('abrir dias 26–30/11, com fim de semana',
  planearAbertura(new Set(), '2026-11-26', '2026-11-30', false, false).aAbrir,
  ['2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30'])
const dia = criarDiaEmBranco({
  id: 1, horasNormaisDia: 480, horarioEntradaPrevisto: '08:30', horarioSaidaPrevisto: '17:00',
  duracaoAlmocoPrevistaMin: 60, horarioInicioAlmocoPrevisto: '12:00', horarioFimAlmocoPrevisto: '13:00',
  toleranciaEntradaMin: 5, toleranciaRegressoAlmocoMin: 5, pausaManhaPermitidaMin: 15, limiarExtraMin: 15,
}, '2026-11-30', 7)
t('dia em branco: falta 8h, manual, por rever',
  [dia.diaSemana, dia.efetivoCalculado, dia.faltaCalculada, dia.manual, dia.estado, dia.batchId],
  ['Segunda', 0, 480, true, 'por_rever', 7])

// ── Resumo mensal ──────────────────────────────────────────────────────────────
const registos = [
  rec('2026-11-02', { classificacaoFalta: 'ferias' }),
  rec('2026-11-03', { classificacaoFalta: 'ferias', feriasMeioDia: true }),
  rec('2026-11-07', { classificacaoFalta: 'ferias' }),                  // férias contam até ao sábado
  rec('2026-11-04', { faltaCalculada: 480 }),                            // injustificada por defeito, dia completo
  rec('2026-11-05', { classificacaoFalta: 'justificada_paga', faltaManualMin: 120, faltaCalculada: 480 }),
  rec('2026-11-06', { extraPrimeiraHora: 60, extraRestantesHoras: 30 }),
  rec('2026-11-08', { extraPrimeiraHora: 60 }),                          // domingo: extra não conta
  rec('2026-11-30', { classificacaoFalta: 'ferias' }),                   // fora do período
  rec('2026-11-04', { employeeId: 9, faltaCalculada: 480 }),             // trabalhador inativo
]
const r = resumoMensal(registos, [ana, { id: 9, nome: 'Zé', empresa: 'MaxLac', ativo: false }], [],
  { inicio: '2026-10-26', fim: '2026-11-25', feriados: F })
t('resumo: só a Ana (o inativo fica de fora)', r.map(x => x.emp.nome), ['Ana'])
t('resumo: férias 2,5 dias = 1200 min', [r[0].ferias.dias, r[0].ferias.min], [2.5, 1200])
t('resumo: injustificada, 1 dia completo', [r[0].injustificada.dias, r[0].injustificada.min, r[0].injustificada.datas[0].diaCompleto], [1, 480, true])
t('resumo: justificada paga 120 min, dia parcial', [r[0].justPaga.dias, r[0].justPaga.min, r[0].justPaga.datas[0].diaCompleto], [1, 120, false])
t('resumo: extras só em dia útil', [r[0].extra1, r[0].extra2], [60, 30])
t('resumo: banco vazio', r[0].banco, { saldoInicial: 0, entradas: 0, saidas: 0, saldoFinal: 0 })

console.log(falhas === 0 ? '\nTudo certo.' : `\n${falhas} falha(s).`)
process.exit(falhas ? 1 : 0)

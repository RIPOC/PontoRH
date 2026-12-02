// Corre os casos de testes/casos-de-teste.json contra o código JavaScript desta pasta.
// Uso:  node codigo-js/verificar.mjs        (a partir da pasta docs/entrega)
import { readFileSync } from 'node:fs'
import { calcularDia } from './calc/timeCalc.js'
import { saldoTotal, resumoPeriodo, maxAcrescimoSemanal, minutosACaducar, minutosCaducados } from './calc/bancoHoras.js'

const casos = JSON.parse(readFileSync(new URL('../testes/casos-de-teste.json', import.meta.url), 'utf8'))
let falhas = 0
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b)

for (const c of casos.calculoDiario) {
  const r = calcularDia(c.slots, c.schedule, c.efetivoImportado)
  const ok = igual(r, c.esperado)
  if (!ok) falhas++
  console.log(ok ? 'OK   ' : 'FALHA', c.id)
}

const m = casos.bancoDeHoras.movimentos, e = casos.bancoDeHoras.esperado
const bancoOk = [
  ['saldoTotal', saldoTotal(m), e.saldoTotal],
  ['resumoPeriodo', resumoPeriodo(m, '2026-10-26', '2026-11-25'), e.resumoPeriodo_26out_a_25nov],
  ['maxAcrescimoSemanal', maxAcrescimoSemanal(m), e.maxAcrescimoSemanal],
  ['minutosACaducar', minutosACaducar(m, '2026-11-30', 30), e.minutosACaducar_em_30_dias_a_partir_de_2026_11_30],
  ['minutosCaducados', minutosCaducados(m, '2026-11-30'), e.minutosCaducados_em_2026_11_30],
]
for (const [nome, obtido, esperado] of bancoOk) {
  const ok = igual(obtido, esperado)
  if (!ok) falhas++
  console.log(ok ? 'OK   ' : 'FALHA', 'banco:', nome)
}
console.log(falhas === 0 ? '\nTudo certo.' : `\n${falhas} falha(s).`)
process.exit(falhas ? 1 : 0)

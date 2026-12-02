// Cálculos puros do banco de horas. O saldo é sempre a soma dos movimentos —
// não há saldo guardado em lado nenhum, por isso nunca dessincroniza.
import { TipoMovimentoBanco } from '../types/enums.js';
// Contributo assinado de um movimento para o saldo:
//   depósito  → +minutos   (horas guardadas)
//   levantamento → −minutos (horas usadas)
//   acerto    → +minutos    (minutos pode ser negativo para corrigir para baixo)
export function contributo(m) {
    if (m.tipo === TipoMovimentoBanco.Levantamento)
        return -m.minutos;
    return m.minutos; // depósito e acerto entram com o seu sinal (acerto pode ser negativo)
}
/** Saldo total de um conjunto de movimentos (já filtrados por trabalhador). */
export function saldoTotal(movs) {
    return movs.reduce((acc, m) => acc + contributo(m), 0);
}
/** Saldo imediatamente antes de uma data (movimentos com data < dataISO). */
export function saldoAntesDe(movs, dataISO) {
    return saldoTotal(movs.filter(m => m.data < dataISO));
}
/** Movimentos dentro de um período [inicio, fim] (datas ISO, inclusivo). */
export function movimentosNoPeriodo(movs, inicio, fim) {
    return movs.filter(m => m.data >= inicio && m.data <= fim);
}
/** Resumo de um período: saldo inicial + entradas − saídas = saldo final. */
export function resumoPeriodo(movs, inicio, fim) {
    const saldoInicial = saldoAntesDe(movs, inicio);
    let entradas = 0;
    let saidas = 0;
    for (const m of movimentosNoPeriodo(movs, inicio, fim)) {
        const c = contributo(m);
        if (c >= 0)
            entradas += c;
        else
            saidas += -c;
    }
    return { saldoInicial, entradas, saidas, saldoFinal: saldoInicial + entradas - saidas };
}
// ── Validade / caducidade ─────────────────────────────────────────────────────
/** Um depósito está caducado se tem validadeAte e já passou (hoje > validadeAte). */
export function estaCaducado(m, hojeISO) {
    return m.tipo === TipoMovimentoBanco.Deposito && !!m.validadeAte && m.validadeAte < hojeISO;
}
/** Minutos depositados que caducam dentro dos próximos `dias` (ainda não caducados). */
export function minutosACaducar(movs, hojeISO, dias) {
    const limite = addDias(hojeISO, dias);
    return movs
        .filter(m => m.tipo === TipoMovimentoBanco.Deposito && m.validadeAte
        && m.validadeAte >= hojeISO && m.validadeAte <= limite)
        .reduce((acc, m) => acc + m.minutos, 0);
}
/** Total já caducado (depósitos cuja validade passou). */
export function minutosCaducados(movs, hojeISO) {
    return movs.filter(m => estaCaducado(m, hojeISO)).reduce((acc, m) => acc + m.minutos, 0);
}
// ── Limites legais (avisos, não bloqueiam) ──────────────────────────────────────
// O "acréscimo" (horas a mais trabalhadas e guardadas) corresponde aos depósitos.
function depositos(movs) {
    return movs.filter(m => m.tipo === TipoMovimentoBanco.Deposito);
}
/** Maior acréscimo depositado num único dia. */
export function maxAcrescimoDiario(movs) {
    const porDia = new Map();
    for (const m of depositos(movs))
        porDia.set(m.data, (porDia.get(m.data) ?? 0) + m.minutos);
    return maxValor(porDia);
}
/** Maior acréscimo depositado numa semana (segunda a domingo). */
export function maxAcrescimoSemanal(movs) {
    const porSemana = new Map();
    for (const m of depositos(movs)) {
        const k = segundaFeiraDe(m.data);
        porSemana.set(k, (porSemana.get(k) ?? 0) + m.minutos);
    }
    return maxValor(porSemana);
}
/** Acréscimo depositado por ano civil (mapa ano → minutos). */
export function acrescimoPorAno(movs) {
    const porAno = new Map();
    for (const m of depositos(movs)) {
        const ano = m.data.slice(0, 4);
        porAno.set(ano, (porAno.get(ano) ?? 0) + m.minutos);
    }
    return porAno;
}
/** Maior acréscimo anual (o ano com mais horas depositadas). */
export function maxAcrescimoAnual(movs) {
    return maxValor(acrescimoPorAno(movs));
}
// ── Helpers de data (strings ISO "YYYY-MM-DD") ──────────────────────────────────
function maxValor(m) {
    let max = 0;
    for (const v of m.values())
        if (v > max)
            max = v;
    return max;
}
export function hojeISO() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function pad(n) { return String(n).padStart(2, '0'); }
function addDias(dataISO, dias) {
    const d = new Date(dataISO + 'T00:00:00');
    d.setDate(d.getDate() + dias);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** Data ISO da segunda-feira da semana a que `dataISO` pertence. */
function segundaFeiraDe(dataISO) {
    const d = new Date(dataISO + 'T00:00:00');
    const dow = (d.getDay() + 6) % 7; // 0 = segunda … 6 = domingo
    d.setDate(d.getDate() - dow);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** Soma `meses` a uma data ISO (para calcular validade por defeito). */
export function addMeses(dataISO, meses) {
    const d = new Date(dataISO + 'T00:00:00');
    d.setMonth(d.getMonth() + meses);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

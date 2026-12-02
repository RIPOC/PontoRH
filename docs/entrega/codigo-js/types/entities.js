export * from './enums.js';
import { Empresa } from './enums.js';
export const DEFAULT_SETTINGS = {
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
};
export const DEFAULT_COMPANY_MAXLAC = {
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
};
export const DEFAULT_COMPANY_ALUMITERMICA = {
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
};

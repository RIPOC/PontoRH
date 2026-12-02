/**
 * Declarados como objectos `const` em vez de `enum` porque o projecto usa
 * `erasableSyntaxOnly`: só é permitida sintaxe que desapareça ao remover os
 * tipos, e um `enum` gera código em runtime. Cada nome fica a valer como valor
 * e como tipo, tal como um enum — `Empresa.MaxLac` e `Record<Empresa, ...>`
 * continuam a funcionar sem alterações nos sítios que os usam.
 */

export const Empresa = {
  MaxLac: 'MaxLac',
  Alumitermica: 'Alumitérmica',
  Desconhecida: 'Desconhecida',
} as const
export type Empresa = (typeof Empresa)[keyof typeof Empresa]

export const TipoRH = {
  Normal: 'Normal',
  ComExtra: 'Com extra',
  FaltaJustificada: 'Falta justificada',
  FaltaInjustificada: 'Falta injustificada',
  FaltaParcialJustificada: 'Falta parcial justificada',
  FaltaParcialInjustificada: 'Falta parcial injustificada',
  Ferias: 'Férias',
  Feriado: 'Feriado',
  Folga: 'Folga',
  Baixa: 'Baixa',
  Licenca: 'Licença',
  ErroPicagem: 'Erro de picagem',
  Compensacao: 'Compensação',
  ExcluirProcessamento: 'Excluir do processamento',
  Outro: 'Outro',
} as const
export type TipoRH = (typeof TipoRH)[keyof typeof TipoRH]

export const TipoDiaOriginal = {
  Normal: 'Normal',
  ComExtra: 'Com extra',
  Falta: 'Falta',
  FaltaParcial: 'Falta parcial',
  Folga: 'Folga',
  Feriado: 'Feriado',
  Indefinido: 'Indefinido',
  Ferias: 'Férias',
  Baixa: 'Baixa',
} as const
export type TipoDiaOriginal = (typeof TipoDiaOriginal)[keyof typeof TipoDiaOriginal]

export const EstadoRegisto = {
  PorRever: 'por_rever',
  Validado: 'validado',
  Conflito: 'conflito',
  Excluido: 'excluido',
} as const
export type EstadoRegisto = (typeof EstadoRegisto)[keyof typeof EstadoRegisto]

export const ClassificacaoFalta = {
  NaoAplicavel: 'nao_aplicavel',
  JustificadaNaoPaga: 'justificada_nao_paga',
  JustificadaPaga: 'justificada_paga',
  Injustificada: 'injustificada',
  Atraso: 'atraso',
  Ferias: 'ferias',
  Formacao: 'formacao',
  ServicoExterno: 'servico_externo',
  DHExtra: 'dh_extra',
  Comercial: 'comercial',
  Compensacao: 'compensacao',   // dia (ou meio dia) de folga pago pelo banco de horas
} as const
export type ClassificacaoFalta = (typeof ClassificacaoFalta)[keyof typeof ClassificacaoFalta]

// Banco de horas: tipo de movimento no extrato de cada trabalhador
export const TipoMovimentoBanco = {
  Deposito: 'deposito',         // horas que o trabalhador guardou (+)
  Levantamento: 'levantamento', // horas que o trabalhador usou (−)
  Acerto: 'acerto',             // correção manual do RH (±)
} as const
export type TipoMovimentoBanco = (typeof TipoMovimentoBanco)[keyof typeof TipoMovimentoBanco]

export const TipoAlerta = {
  Duplicado: 'duplicado',
  Conflito: 'conflito',
  SemPicagem: 'sem_picagem',
  PicagemImpar: 'picagem_impar',
  ExtraElevado: 'extra_elevado',
  SemEmpresa: 'sem_empresa',
  Indefinido: 'indefinido',
  FaltaPendente: 'falta_pendente',
  HorarioPorConfigurar: 'horario_por_configurar',
  DivergenciaEfetivo: 'divergencia_efetivo',
  MenosDe8h: 'menos_de_8h',
  AtrasoManha: 'atraso_manha',
  AtrasoAlmoco: 'atraso_almoco',
  ExcessoPausaManha: 'excesso_pausa_manha',
} as const
export type TipoAlerta = (typeof TipoAlerta)[keyof typeof TipoAlerta]

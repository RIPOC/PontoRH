// Associar um nome escrito num ficheiro a um trabalhador que já existe.
//
// Serve quando o ficheiro não traz número de funcionário (ex.: folhas transcritas
// à mão) e a única forma de ligar as picagens à pessoa certa é o nome. Os nomes
// raramente vêm escritos exactamente da mesma maneira — maiúsculas, acentos,
// "da"/"dos", uma letra trocada, um apelido a mais — por isso a comparação
// tolera isso, mas só dá uma resposta quando há UM candidato claro.
import type { Employee } from '../types/entities'

const PARTICULAS = new Set(['da', 'de', 'do', 'das', 'dos', 'e'])

/** Minúsculas, sem acentos, só letras/números separados por um espaço. */
export function normalizarNome(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Palavras do nome, já normalizadas e sem partículas ("da", "dos"…). */
export function palavrasDoNome(s: string): string[] {
  return normalizarNome(s).split(' ').filter(p => p && !PARTICULAS.has(p))
}

function distanciaEdicao(a: string, b: string): number {
  const linha = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let anterior = linha[0]
    linha[0] = i
    for (let j = 1; j <= b.length; j++) {
      const guardado = linha[j]
      linha[j] = Math.min(
        linha[j] + 1,                                    // apagar
        linha[j - 1] + 1,                                // inserir
        anterior + (a[i - 1] === b[j - 1] ? 0 : 1),      // trocar
      )
      anterior = guardado
    }
  }
  return linha[b.length]
}

function mesmaPalavra(a: string, b: string): boolean {
  if (a === b) return true
  // Uma letra trocada ("venancio"/"venacio") só se perdoa em palavras compridas,
  // para não confundir nomes curtos diferentes ("ana"/"ano").
  return a.length >= 5 && b.length >= 5 && distanciaEdicao(a, b) <= 1
}

export type ConfiancaAssociacao = 'exato' | 'sugestao'

export interface AssociacaoNome {
  employee: Employee
  /** exato: mesmo nome (a menos de acentos/maiúsculas/partículas). sugestao: parecido, convém confirmar. */
  confianca: ConfiancaAssociacao
}

/**
 * Procura o trabalhador a que um nome do ficheiro corresponde.
 * Devolve null quando não há candidato, ou quando há mais de um (nunca adivinha).
 */
export function associarPorNome(nome: string, employees: Employee[]): AssociacaoNome | null {
  const alvo = palavrasDoNome(nome)
  if (alvo.length === 0) return null

  const chave = alvo.join(' ')
  const exatos = employees.filter(e => palavrasDoNome(e.nome).join(' ') === chave)
  if (exatos.length === 1) return { employee: exatos[0], confianca: 'exato' }
  if (exatos.length > 1) return null

  const parecidos = employees.filter(e => {
    const outro = palavrasDoNome(e.nome)
    const [curto, longo] = alvo.length <= outro.length ? [alvo, outro] : [outro, alvo]
    if (curto.length < 2) return false                 // um só nome não chega para ter certeza
    if (!mesmaPalavra(alvo[0], outro[0])) return false // o primeiro nome tem de coincidir
    // cada palavra do nome mais curto tem de aparecer, pela mesma ordem, no mais comprido
    // (ex.: "João Jordão" dentro de "João Ricardo dos Santos Jordão")
    let i = 0
    for (const palavra of longo) {
      if (i < curto.length && mesmaPalavra(curto[i], palavra)) i++
    }
    return i === curto.length
  })
  return parecidos.length === 1 ? { employee: parecidos[0], confianca: 'sugestao' } : null
}

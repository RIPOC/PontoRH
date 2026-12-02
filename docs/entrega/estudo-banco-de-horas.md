# Estudo: Banco de Horas no PontoRH

> Estudo técnico‑legal e proposta de desenho. Data: 2026‑10‑29.
> Objetivo: perceber o que é o "banco de horas", o que a lei permite em Portugal
> em 2026, e como aplicá‑lo no PontoRH aproveitando o que o sistema já calcula.

---

## 1. Resumo executivo (TL;DR)

- **O que é:** em vez de pagar as horas a mais como horas extra e descontar as
  horas a menos como falta, o banco de horas **acumula um saldo** (positivo ou
  negativo) que depois se compensa com tempo de descanso (ou, no fim, se paga/desconta).
- **O PontoRH já tem 90% do motor para isto.** Cada dia já calcula `efetivoCalculado`
  e `horasNormaisDia`. O banco de horas é essencialmente **o somatório, por
  trabalhador, de `efetivo − normais` ao longo do tempo**. A classificação
  **"D.H. Extra"** que já existe é uma versão primitiva e não‑persistente disto.
- **Atenção legal (2026):** o banco de horas **individual** (por acordo direto
  trabalhador‑empregador) foi **eliminado em 2019** e a tentativa de o repor em
  2026 **foi chumbada no Parlamento (19/06/2026)**. Hoje, legalmente, só existe
  banco de horas **por convenção coletiva (art. 208.º)** ou **grupal (art. 208.º‑B)**.
  → Antes de o usar como "banco de horas" oficial, confirmem com o contabilista/jurista
  se a MaxLac/Alumitérmica têm instrumento coletivo que o preveja. **Isto não é
  aconselhamento jurídico** — é informação geral para enquadrar a decisão.
- **Proposta (atualizada após conversa):** não é *netting* automático de todos os dias.
  É um **banco controlado por pedido** — o trabalhador **pede para guardar** horas que
  fez a mais e, mais tarde, **pede para as usar**. O PontoRH guarda um **livro de
  movimentos (ledger)** por trabalhador: cada **depósito** (+), cada **levantamento** (−),
  o **saldo corrente** e o **histórico**. O sistema **impede/avisa** quando se tenta gastar
  mais do que há e quando se ultrapassam limites. É isto que dá o *controlo* das horas.

---

## 2. Enquadramento legal (Portugal, estado em outubro de 2026)

O banco de horas permite **aumentar o período normal de trabalho** (trabalhar mais
num dia/semana) para depois compensar com **menos horas, dias de folga ou pagamento**,
dentro de limites. Existem/exist**iram** três modalidades:

| Regime | Base jurídica | Como se institui | Acréscimo diário | Semanal | Anual | Estado 2026 |
|---|---|---|---|---|---|---|
| **Por convenção coletiva** | Art. 208.º CT | Instrumento de regulamentação coletiva (IRCT) | até **4h** | até **60h** | até **200h** (afastável por IRCT, até 12 meses, p/ evitar despedimentos) | **Em vigor** |
| **Grupal** | Art. 208.º‑B CT | IRCT, **ou** referendo com aprovação de **≥ 65%** dos trabalhadores abrangidos | até **2h** | até **50h** | até **150h** | **Em vigor** |
| **Individual** | (antigo) Art. 208.º‑A CT | Acordo direto empregador↔trabalhador | (2h / 50h / 150h) | — | — | **Revogado** (Lei 93/2019, desde 01/10/2019). Reposição proposta em 2026 **chumbada** em 19/06/2026 |

Notas importantes:

- **Compensação:** as horas acumuladas compensam‑se por **redução equivalente** do
  tempo de trabalho, **dias/meias‑jornadas de folga** ou **pagamento** — conforme o
  que o instrumento definir. A proposta (chumbada) de 2026 previa, para o individual,
  **+25%** se o trabalho a mais não fosse gozado em descanso. Para os regimes em vigor,
  os termos de compensação vêm do IRCT.
- **Antecedência:** normalmente exige‑se comunicação ao trabalhador com antecedência
  (p. ex. os dias/horas em que vai trabalhar a mais ou gozar a compensação).
- **As fontes públicas divergem** em alguns números (versões diferentes da lei ao
  longo dos anos). Os valores acima são os mais recentes e consistentes, mas **devem
  ser confirmados no Código do Trabalho consolidado (Diário da República)** e com o
  contabilista antes de qualquer aplicação formal.

**Conclusão prática para a MaxLac/Alumitérmica:** como PME sem (provável) IRCT próprio
que preveja banco de horas, a figura legal "banco de horas" pode não estar disponível.
Mas **nada impede uma ferramenta interna de "saldo de horas" / compensação** para
gestão — desde que o pagamento de trabalho suplementar e as regras de faltas continuem
a respeitar a lei quando aplicável. O desenho abaixo separa claramente **"o que é só
gestão interna"** de **"o que teria efeitos legais/salariais"**.

---

## 3. O que o PontoRH já tem (e serve de alicerce)

Por cada dia (`TimeRecord`) o sistema já calcula, em minutos:

- `horasNormaisDia` — o período normal desse trabalhador nesse dia (ex.: 480 = 8h).
- `efetivoCalculado` — o tempo efetivamente trabalhado (picagens pareadas + pausa manhã creditada).
- `faltaCalculada = max(0, horasNormaisDia − efetivoCalculado)` — défice.
- `extraCalculado` — excedente além do normal, **só a partir de `limiarExtraMin`** (15 min),
  dividido em `extraPrimeiraHora` (1ª hora) e `extraRestantesHoras`.
- Overrides manuais: `faltaManualMin`, `extra1ManualMin`, `extra2ManualMin`.
- Classificação da falta (`classificacaoFalta`), incluindo **`DHExtra`**.

E já existe o conceito de **período de análise** (`ImportBatch.periodoInicio/Fim`,
tipicamente dia 26 a 25), que o Resumo Mensal já usa.

### A pista que já lá está: "D.H. Extra"

A classificação **D.H. Extra** já faz, hoje, algo muito próximo de um banco de horas
**de um só período**: nos totais das Picagens, o tempo de falta de um dia classificado
como D.H.Extra é **descontado da soma de horas extra do período** (pode ficar negativo).
Ou seja, já se faz *netting* de faltas contra extras — só que:

- é **só dentro do período visível** (não há saldo que transita);
- não há **saldo acumulado por trabalhador**;
- não há **limites** nem **avisos**;
- não distingue "fui gozar banco" de "faltei".

> **O banco de horas é a generalização persistente do D.H. Extra.**

---

## 4. Conceito central

Defina‑se, por dia e por trabalhador, o **saldo diário assinado**:

```
saldoDia = efetivoEfetivo − horasNormaisDia
```

- `saldoDia > 0` → trabalhou a mais nesse dia (crédito ao banco).
- `saldoDia < 0` → trabalhou a menos (débito ao banco).
- Dias não‑úteis, férias, feriados, folgas → **não contam** (saldo 0), salvo decisão em contrário.

E o **saldo acumulado** de um trabalhador até uma data:

```
saldoAcumulado(t) = saldoInicial + Σ saldoDia  (de todos os dias elegíveis até t)
```

Este número — **positivo = horas a favor do trabalhador** (a gozar/pagar),
**negativo = horas em dívida** (a recuperar) — é o coração do banco de horas.

A grande decisão de desenho é: **que dias entram no `Σ` e com que valor** (ver §5 e §6).

---

## 5. Modelo escolhido: banco controlado por pedido (livro de movimentos)

> Decisão tomada na conversa: o banco **não** é automático. Nada entra no banco sem
> um **pedido** do trabalhador que o RH regista. O cálculo atual (extra pago, falta
> classificada) **mantém‑se igual** para quem não usa o banco.

A ideia é um **extrato bancário de horas** por trabalhador:

```
saldo = Σ depósitos − Σ levantamentos
```

- **Depósito (+):** o trabalhador fez horas a mais e **pediu para guardar** N horas
  (em vez de as receber como extra). O RH regista o depósito.
- **Levantamento (−):** o trabalhador **usou** N horas do banco (folga, sair mais cedo,
  entrar mais tarde, meia jornada, dia inteiro). O RH regista o levantamento.
- **Acerto (±):** correção manual do RH (migração de saldo antigo, engano, etc.).

O *controlo* que pediste vem de três coisas: **(1)** cada movimento fica registado com
data, quem/porquê e a que dia de picagem está associado; **(2)** o **saldo corrente** está
sempre à vista; **(3)** o sistema **avisa/impede** gastar mais do que existe e sinaliza
limites legais e validade.

### Porquê um ledger e não netting automático
- Fiel ao fluxo real ("o trabalhador pede"): nada entra sem decisão.
- Não mexe no apuramento atual de extra/faltas — **zero regressão**.
- Histórico auditável: dá para explicar ao trabalhador exatamente de onde vem cada hora.

---

## 6. Proposta em detalhe

### 6.1 Modelo de dados

A peça nova é **um movimento** (o "lançamento" no extrato). Tudo o resto deriva daqui.

```ts
type TipoMovimentoBanco = 'deposito' | 'levantamento' | 'acerto'

interface BancoMovimento {
  id?: number
  employeeId: number
  data: string                 // ISO "YYYY-MM-DD" — dia a que o movimento respeita
  tipo: TipoMovimentoBanco
  minutos: number              // sempre positivo; o sinal vem do `tipo`
  recordId?: number            // dia de picagem associado (origem do depósito / dia de folga)
  batchId?: number             // período/lote em que foi lançado (para relatórios)
  descricao?: string           // "pedido do trabalhador", "folga tarde", "acerto migração"…
  dataRegisto: string          // ISO datetime — quando o RH o registou
  validadeAte?: string         // ISO date — opcional: depósito caduca nesta data
}
```

Regras de sinal e saldo:
```
contributo(m) = (m.tipo === 'levantamento') ? −m.minutos
              : (m.tipo === 'acerto')        ?  m.minutos (pode ser negativo via minutos<0)
              :                                 +m.minutos      // depósito
saldo(trabalhador) = Σ contributo(m)   sobre todos os seus movimentos
```

**`Employee`** — flag opcional só para mostrar/esconder a coluna e ativar avisos:
```ts
bancoHoras?: boolean          // trabalhador usa banco de horas
```

**`ClassificacaoFalta`** — novo valor, para o dia em que se **gasta** o banco:
```ts
Compensacao = 'compensacao'   // dia (ou meio dia) de folga pago pelo banco de horas
```
Não é falta injustificada nem desconta salário; o "custo" desse dia é o **levantamento**
associado. Suporta **meio dia** (reutiliza a mecânica já feita para "½ dia" de férias).

> Não é preciso guardar "saldo acumulado" em lado nenhum: é sempre a soma dos movimentos.
> Mais simples e impossível de dessincronizar. (Se um dia os dados crescerem muito,
> otimiza‑se com um saldo de abertura por período — ver 6.3.)

### 6.2 Como se registam os movimentos (o fluxo de controlo)

**Depositar horas (o trabalhador pediu para guardar):**
- a partir de um **dia com horas extra**, botão **"→ Banco"** na linha das Picagens:
  transfere as horas extra desse dia para um **depósito** e **deixa de as pagar** (põe
  `extra1ManualMin`/`extra2ManualMin` a 0 nesse dia, como já é possível hoje, e cria o
  `BancoMovimento` de depósito). Fica rastreável: o depósito aponta para o `recordId`.
- ou um **depósito manual** na página do Banco (quantidade + data + descrição), para casos
  que não venham de uma linha específica.

**Levantar horas (o trabalhador vai usar):**
- marca‑se o dia de folga como **`Compensacao`** (dia inteiro ou meio dia) → cria um
  **levantamento** do valor em falta desse dia; ou
- **levantamento manual** na página do Banco (ex.: saiu 2h mais cedo em vários dias).

**Acerto:** lançamento livre do RH (migrar saldo que já existia em papel, corrigir enganos).

### 6.3 Períodos e transição

- O saldo é **corrido** (não precisa de "fechar" nada): soma sempre todos os movimentos.
- Para relatórios por período (26→25), cada movimento tem `data`/`batchId`, por isso dá
  para mostrar **"saldo no início do período + entradas − saídas = saldo no fim"**.
- Opcional (mais tarde): um movimento de **`acerto` de abertura** por período para "selar"
  históricos antigos e acelerar — não é necessário para funcionar.

### 6.4 Controlo e validações (o coração do "controlar as horas")

- **Saldo sempre visível** por trabalhador (corrente e no período).
- **Não deixar gastar o que não há:** ao registar um levantamento que deixe o saldo
  negativo, **avisa** (ou bloqueia, conforme decisão §8) — "saldo insuficiente: tem 3h15,
  tenta levantar 8h".
- **Validade:** depósito pode ter `validadeAte`; o sistema assinala horas **a caducar**
  e quanto já **caducou** (não gozado a tempo).
- **Rastreabilidade:** cada folga de compensação liga ao(s) depósito(s) que a pagaram;
  cada depósito mostra de que dia de trabalho veio.
- **Coerência com as Picagens:** horas que foram para o banco **não** aparecem também como
  extra pago (o botão "→ Banco" zera o extra pago desse dia), para não pagar e guardar as mesmas horas.

### 6.5 Limites e avisos legais (Fase 3)

Config por empresa (ou global): `regimeBanco` = `coletivo | grupal | interno`, com os tetos
da tabela do §2. O sistema **não bloqueia**, mas **avisa** (alerta amarelo) quando:
- o acréscimo **diário** passa 4h/2h;
- a **semana** passa 60h/50h de acréscimo acumulado;
- o **ano** passa 200h/150h;
- o saldo positivo está perto do **prazo de validade** (configurável) sem ter sido gozado.

### 6.6 Interface

- **Picagens:** nos dias com horas extra, botão **"→ Banco"** na linha (deposita essas
  horas e deixa de as pagar). Nos dias de folga, a classificação **"Compensação"** (dia/meio dia)
  cria o levantamento. Pequeno indicador de **saldo corrente** do trabalhador filtrado no rodapé.
- **Nova página "Banco de Horas"** (o extrato): seletor de trabalhador → **saldo atual** grande,
  depois a **tabela de movimentos** (data, tipo +/−, minutos, saldo corrido, origem, descrição),
  com botões **"Depositar"**, **"Levantar"** e **"Acerto"**. Avisos de saldo negativo / horas a caducar.
  Filtro por período (26→25) com "saldo inicial + entradas − saídas = saldo final".
- **Ficha do trabalhador:** toggle **"Usa banco de horas"** (como o toggle "Comercial").
- **Resumo Mensal:** coluna extra com **entradas / saídas / saldo** do período por trabalhador.

### 6.7 Exportação

Nova folha no Excel: **"Banco de Horas"** — saldo inicial, créditos, débitos, compensações,
saldo final e sinalização de limites, por trabalhador.

### 6.8 Casos especiais (checklist)

- **Nada entra sozinho:** como tudo é por pedido, férias, feriados, folgas e picagens
  incompletas **não geram movimentos** — só há movimento quando o RH o lança.
- **Depósito a partir de um dia com extra:** ao usar "→ Banco", zerar o extra pago desse
  dia (via `extra1ManualMin`/`extra2ManualMin = 0`) para não pagar **e** guardar.
- **Levantamento = dia "Compensação":** não conta como falta injustificada nem desconta
  salário; suporta meio dia.
- **Comerciais:** normalmente fora do banco — não se mostra a coluna se não tiverem a flag.
- **D.H.Extra (atual):** passa a ser um caso do banco — um levantamento associado ao dia;
  pode manter‑se como atalho que cria esse movimento.
- **Apagar movimentos:** permitir anular um movimento (com histórico) para corrigir enganos.

---

## 7. Plano de implementação faseado

| Fase | Entrega | Esforço |
|---|---|---|
| **1 — Extrato e movimentos** | Entidade `BancoMovimento`; flag `bancoHoras`; página **"Banco de Horas"** com saldo e tabela de movimentos; botões Depositar / Levantar / Acerto manuais. Já dá para **controlar as horas**. | Médio‑baixo |
| **2 — Integração com Picagens** | Botão **"→ Banco"** nos dias com extra (deposita e deixa de pagar); classificação **"Compensação"** (dia/meio dia) que cria o levantamento; indicador de saldo no rodapé. | Médio |
| **3 — Validações & limites** | Aviso/bloqueio de saldo negativo; validade/caducidade de depósitos; (se aplicável) tetos legais e avisos diário/semanal/anual. | Médio |
| **4 — Relatórios** | Coluna no Resumo Mensal; folha **"Banco de Horas"** no Excel. | Baixo |

Recomendação: **começar pela Fase 1**. Mesmo só com movimentos manuais, já têm o controlo
(saldo, histórico, quem pediu o quê). A Fase 2 depois automatiza a entrada a partir das picagens.

---

## 8. Decisões que ainda preciso (poucas)

1. **Depósito a partir das picagens:** quando se manda horas extra "→ Banco", confirmas que
   essas horas **deixam de ser pagas** como extra (senão seria pagar e guardar as mesmas)? *(assumo que sim)*
2. **Saldo negativo:** permitir ficar negativo com **aviso**, ou **bloquear** levantamentos sem saldo?
   *(assumo: avisar, não bloquear — há casos de "adiantar" folga)*
3. **Validade:** as horas depositadas **caducam**? Se sim, ao fim de quanto tempo (ex.: 12 meses)?
   *(assumo: campo opcional por depósito, sem caducidade por defeito)*
4. **Unidade/arredondamento:** registar ao minuto (como o resto da app) ou arredondar a meias‑horas?
   *(assumo: ao minuto, HH:MM)*
5. **Limites legais (Fase 3):** querem os avisos de tetos (2/50/150 ou 4/60/200), ou nesta fase
   basta o controlo interno de saldo? *(assumo: Fase 3, opcional)*

Se concordares com os *assumo*, começo já a **Fase 1** (entidade de movimentos + página "Banco de Horas").

---

## 9. Fontes (a confirmar no Diário da República e com contabilista)

- [Artigo 208.º‑B — Banco de horas grupal (informador.pt)](https://informador.pt/legislacao/lexit/codigos/direito-laboral/codigo-do-trabalho/livro-i-parte-geral-2/titulo-ii-contrato-de-trabalho/capitulo-ii-prestacao-do-trabalho/seccao-ii-duracao-e-organizacao-do-tempo-de-trabalho/subseccao-ii-limites-da-duracao-do-trabalho/artigo-208-o-b-banco-de-horas-grupal/)
- [Artigo 208.º — Banco de horas por regulamentação coletiva (sabiasque.pt)](https://sabiasque.pt/codigo-trabalho/1295-artigo-208-banco-de-horas-por-regulamentacao-coletiva.html)
- [Artigo 208.º‑B — Banco de horas grupal (sabiasque.pt)](https://sabiasque.pt/codigo-trabalho/2817-artigo-208-b-banco-de-horas-grupal.html)
- [Banco de horas: como funciona e modalidades (Factorial)](https://factorialhr.pt/blog/banco-de-horas-em-portugal/)
- [Horas extra e banco de horas: regras, limites, custos (Checkmate)](https://www.checkmate.pt/artigos/horas-extra-banco-de-horas)
- [Banco de horas individual 2026 — reforma (despacho.pt)](https://despacho.pt/guias/banco-de-horas-individual-2026)
- [Banco de horas individual e contratos: medidas chumbadas (ECO, 23/06/2026)](https://eco.sapo.pt/2026/06/23/banco-de-horas-individual-e-contratos-mais-longos-as-medidas-que-ficam-pelo-caminho-com-chumbo-laboral/)
- [Banco de horas individual: o que pode mudar (Renascença, 07/05/2026)](https://rr.pt/noticia/amp/politica/2026/05/07/banco-de-horas-individual-o-que-pode-mudar-para-os-trabalhadores/469673/)

> **Aviso:** a secção legal é informação geral, não aconselhamento jurídico. A aplicação
> concreta à MaxLac/Alumitérmica deve ser validada com o vosso contabilista/jurista e com
> o Código do Trabalho consolidado em vigor à data.

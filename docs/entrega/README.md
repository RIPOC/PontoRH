# PontoRH (picagens-rh): especificação completa para levar para o ponto-ensaio

Versão descrita: **PontoRH 1.1.0** (30/11/2026).
Este pacote descreve **tudo o que o PontoRH faz e como o faz**: as regras de cálculo, a gestão das picagens, as
faltas e férias, o banco de horas, o resumo mensal, a exportação e os ecrãs. Serve para quem vai implementar
estas funcionalidades no programa web onde as pessoas picam (`ponto-ensaio.vercel.app`).

Não inclui dados reais nem histórico de picagens (ficam para uma fase posterior). Não descreve a integração:
essa parte fica com quem conhece o ponto-ensaio.

> **O que o ponto-ensaio é (observado):** uma aplicação web em JavaScript simples (um único `app.js`), no Vercel,
> com login por código + PIN. Por isso, esta pasta traz a lógica **também em JavaScript** (`codigo-js/`), pronta
> a importar no browser ou em Node, sem compilar.

---

## 1. O que está na pasta

| Pasta / ficheiro | Conteúdo |
|---|---|
| **`README.md`** | Este documento: a especificação funcional. |
| **`codigo-js/`** | **Lógica em JavaScript (módulos ES), pronta a usar.** `calc/` (cálculo do dia e banco de horas), `gestao/` (classificações, resumo mensal, abrir dias…), `utils/`, `types/` (constantes). |
| `codigo-js/verificar.mjs` | Testa o cálculo e o banco contra `testes/casos-de-teste.json`. |
| `codigo-js/verificar-gestao.mjs` | Testa as regras de gestão (24 testes, valores calculados à mão). |
| **`codigo/`** | A mesma lógica em **TypeScript** (fonte). Além disso: `referencia-db/` (regras que tocam na base de dados: abrir dias, banco, trabalhadores) e `parsing/` (leitura dos Excel da máquina: só serve para importar ficheiros antigos). |
| **`testes/casos-de-teste.json`** | 11 dias e 1 cenário de banco de horas, com o resultado esperado, gerados pelo código real. |
| **`estudo-banco-de-horas.md`** | Enquadramento legal (Portugal 2026) e desenho do banco de horas. |

Como correr os testes (Node 18+), a partir desta pasta:

```powershell
node codigo-js/verificar.mjs
node codigo-js/verificar-gestao.mjs
```

Uso mínimo no browser:

```js
import { calcularDia } from './codigo-js/calc/timeCalc.js'
const horario = { horasNormaisDia: 480, horarioEntradaPrevisto: '08:30', horarioSaidaPrevisto: '17:00',
  duracaoAlmocoPrevistaMin: 60, horarioInicioAlmocoPrevisto: '12:00', horarioFimAlmocoPrevisto: '13:00',
  toleranciaEntradaMin: 5, toleranciaRegressoAlmocoMin: 5, pausaManhaPermitidaMin: 15, limiarExtraMin: 15 }
const dia = calcularDia({ E1:'08:30', S1:'12:00', E2:'13:00', S2:'18:10', E3:'', S3:'', E4:'', S4:'' }, horario, 0)
// dia.efetivoCalculado = 520, dia.extraCalculado = 40, dia.extraPrimeiraHora = 40 …
```

---

## 2. Visão geral: para que serve o PontoRH

É uma ferramenta de **RH para processar o mês**. Para cada trabalhador e cada dia do período (por defeito
**dia 26 a dia 25**), recebe as picagens (entradas/saídas) e produz:

- horas **efetivas**, **em falta** e **extra** (com a 1ª hora extra separada das restantes);
- **atrasos** (de manhã e no regresso do almoço) e **excesso de pausa** da manhã;
- avisos de dias estranhos (menos de 8h, picagem a faltar, conflitos);
- a **classificação das faltas** (justificada paga/não paga, injustificada, férias, formação…);
- um **resumo mensal por trabalhador** (a folha para o processamento salarial) e **exportação para Excel**;
- um **banco de horas** com extrato por trabalhador.

O trabalho típico do RH num mês: abrir o período → rever as picagens dia a dia (corrigir horas, classificar faltas,
marcar férias) → validar → imprimir/exportar o resumo mensal.

Há **duas empresas** (MaxLac e Alumitérmica) e um estado "Desconhecida" (por classificar).
Tudo o que é duração está em **minutos inteiros**; horas do dia em `"HH:MM"`; datas em `"YYYY-MM-DD"`.

---

## 3. Mapa dos ecrãs (menu lateral)

### 3.1 Dashboard
Cartões com totais de todos os registos: horas efetivas, em falta, extra (com "+X acima da 1ª hora"), dias com menos de
8h, alertas ativos, nº de trabalhadores. Tabela "Resumo por trabalhador" (efetivo, falta, extra, 1ª hora extra, dias < 8h,
nº de conflitos/atrasos) com ligação à ficha. Mostra as últimas importações.

### 3.2 Importar ficheiro *(só relevante enquanto as picagens vierem de ficheiros)*
Lê o Excel/CSV do relógio, mostra pré-visualização e cria um **lote** (período + empresa). Deteta o formato "por blocos" da
máquina (um bloco por trabalhador). Remove duplicados exatos, deteta conflitos (mesmo trabalhador + dia com dados diferentes).
Se o ficheiro não traz número de funcionário, associa cada nome a um trabalhador existente (pré-visualização com sugestões a
confirmar; recusa se dois nomes caírem no mesmo trabalhador). Lista as importações anteriores com **Eliminar lote**
(apaga as picagens e alertas desse lote; não apaga trabalhadores nem movimentos do banco).
*Com picagens nascidas no próprio sistema, este ecrã desaparece.*

### 3.3 Empresas
Um cartão por empresa com o **horário padrão** (entrada, saída, início/fim/duração do almoço, horas normais, limiar de extra,
tolerâncias, pausa da manhã) e nº de trabalhadores (e quantos têm horário por configurar). Editar o padrão pode **aplicar a todos
os trabalhadores da empresa** (e recalcula os dias deles).

Valores iniciais:

| | MaxLac | Alumitérmica |
|---|---|---|
| Entrada / saída | 08:30 / 17:00 | 08:30 / 17:30 |
| Almoço | 12:00–13:00 (60 min) | 12:30–13:30 (60 min) |
| Horas normais | 8h (480) | 8h (480) |
| Pausa da manhã permitida | 15 min | 15 min |
| Tolerância de entrada / regresso do almoço | 5 / 5 min | 5 / 5 min |
| Limiar para contar extra | 15 min | 15 min |

### 3.4 Trabalhadores (lista) e ficha
- **Lista**: pesquisa por nome/número; filtros por empresa (incl. "Por classificar"), ativos/inativos e "Horário por configurar".
  Colunas: empresa, nº, nome, departamento, horário, horas normais, estado.
- **Novo trabalhador**: exige nome e número; o número tem de ser **único**. O horário parte do da empresa escolhida
  (e acompanha a mudança de empresa até se mexer no horário à mão).
- **Editar** (duas abas): *Dados pessoais* (nome, número, empresa, departamento, ativo, **comercial**, **usa banco de horas**,
  observações) e *Horário* (entrada/saída, horas normais, almoço, tolerâncias, pausa, limiar; botão "Defaults da empresa").
  **Guardar recalcula todos os dias** do trabalhador com o horário novo.
- **Eliminar trabalhador**: só se não tiver nenhuma picagem (confirmação em dois passos).
- **Copiar horário**: selecionar trabalhadores + escolher um como "fonte" → copia o horário e recalcula.
- Trabalhadores sem empresa aparecem num aviso com botões rápidos **ML** / **AT**.
- **Ficha do trabalhador**: cartões (efetivo, falta, extra, 1ª hora extra, extra +, dias < 8h, atrasos), selos
  (Inativo / Comercial / Banco de horas) e o detalhe diário com estado e cores.

### 3.5 Picagens (o ecrã principal do RH)
Tabela de dias, **50 por página**, com seleção de linhas. Colunas:
`Emp · Nº · Nome · Data · Dia · Tipo · E1 S1 E2 S2 E3 S3 E4 S4 · Pausa · Almoço · Efetivo · Falta · Class. Falta · Extra 1 · Extra 2 · Banco · Atraso · Estado`.

**Filtros**: pesquisa (nome, número, data), trabalhador, lote/período, empresa, estado, "Ignorar sáb." e "Ignorar dom.".
Só aparecem trabalhadores **ativos**.

**Comportamento das células** (tudo recalcula e marca o dia como "editado"):
- **E1…S4 editáveis**: clicar → escrever `HH:MM`; vazio limpa a picagem; valor inválido (≤ 00:00 ou ≥ 24:00) é ignorado.
  Editar recalcula o dia todo com o horário do trabalhador, mantendo classificações e valores manuais.
- **Falta editável** (quando a classificação admite falta): vazio volta ao calculado; valor sobrepõe-se (`faltaManualMin`).
- **Extra 1 e Extra 2 editáveis**: `00:00` **ignora** essa hora extra; vazio volta ao calculado. Valores manuais ficam sublinhados.
- **Class. Falta**: lista de classificações; em dia não útil mostra "Feriado/Folga/Sábado/Domingo". Com "Férias" aparece o botão **½ dia**.
- **Banco** (só para trabalhadores com banco de horas): botão **→ Banco** (pré-preenchido com o extra do dia; pode guardar só parte)
  ou, se já houver depósito, "HH:MM no banco ↩" para repor.
- **Estado**: clicar alterna *Validado* ↔ *Por rever*.

**Cores das linhas**: vermelho = conflito ou trabalhou menos de 8h; verde = tem extra; cinzento = dia não útil; verde claro = validado.
Barra esquerda: vermelha = conflito, amarela = editado manualmente, laranja = picagem incompleta (⚠ também na coluna Tipo).

**Ações em bloco** (com linhas selecionadas; "selecionar todos" apanha **todos os registos filtrados**, não só a página):
classificar vários dias de uma vez (ex.: férias seguidas), marcar como validados, marcar como por rever.

**Rodapé de totais** (sobre todos os registos filtrados): falta, extra 1, extra 2 (pode ser negativo por causa do D.H. Extra).
**Cartões de resumo** por classificação (just. paga, just. não paga, injustificada, formação, férias em dias, serviço externo,
comercial, compensação, ignorar, D.H. Extra), mais atrasos, extra 1 e extra 2.
Com um trabalhador filtrado, o cabeçalho mostra o **saldo do banco de horas**.

**Abrir dias** (botão): cria dias em branco para um trabalhador num intervalo de datas (ver §6.8).

### 3.6 Banco de Horas
Escolher empresa e trabalhador (os que usam banco aparecem primeiro). Cartões: **saldo atual**, total depositado, total levantado.
Botões **Depositar**, **Levantar** e **Acerto** (formulário: data, tempo `HH:MM`, sinal ± no acerto, validade opcional no depósito,
descrição). Extrato com data, tipo, horas, **saldo corrido**, origem e descrição; pode **apagar** um movimento. Avisos: saldo negativo
(levantar mais do que há), tetos diário/semanal/anual, horas a caducar nos próximos 30 dias e horas já caducadas.
Regras completas em §6.5.

### 3.7 Alertas
Lista de alertas ativos (erro/aviso/info) com data e descrição, botão **Resolver** (um a um ou todos), e os últimos 20 resolvidos.
O menu mostra o nº de alertas ativos num selo vermelho. Ver §6.9.

### 3.8 Exportar
- **Excel** com 7 folhas (§7).
- **Backup JSON** e **Restaurar backup** (ver nota na §9: o backup atual não inclui o banco de horas).
- **Recalcular tudo**: reaplica o cálculo a todos os dias com o horário atual de cada trabalhador (não toca em horários nem em
  classificações manuais) e cria alertas de picagem incompleta em falta.
- **Apagar todos os dados** (com confirmação).

### 3.9 Listagens → Resumo Mensal
A folha de processamento (§6.7). Filtros de empresa e lote; botão **Imprimir / PDF** (A4 horizontal, impressão compacta).

### 3.10 Configurações
Período padrão (dia de início/fim), parâmetros de cálculo por defeito, **teto/validade do banco de horas** e **lista de feriados**.
Ver o aviso na §9: os parâmetros de cálculo por defeito **não são usados** pelo cálculo; só os **feriados** e os valores do banco são lidos.

---

## 4. Modelo de dados (`codigo/types/entities.ts`)

**Company**: nome, horasNormaisDia, pausaManhaPermitidaMin, toleranciaEntradaMin, toleranciaRegressoAlmocoMin, limiarExtraMin,
horarioEntradaPadrao, horarioSaidaPadrao, duracaoAlmocoPadraoMin, horarioInicioAlmocoPadrao, horarioFimAlmocoPadrao.

**Employee**: numero (único), nome, empresa, departamento, ativo, `comercial`, `bancoHoras`, horarioPorConfigurar, observacoes,
primeiraVezVisto, ultimaAtualizacao e o **horário individual**: horasNormaisDia, horarioEntradaPrevisto, horarioSaidaPrevisto,
duracaoAlmocoPrevistaMin, horarioInicioAlmocoPrevisto, horarioFimAlmocoPrevisto, toleranciaEntradaMin, toleranciaRegressoAlmocoMin,
pausaManhaPermitidaMin, limiarExtraMin.

**TimeRecord** (um dia de um trabalhador):
- Identificação: employeeId, batchId (lote/período), data, diaSemana ("Segunda"…"Domingo").
- Picagens: `E1,S1,E2,S2,E3,S3,E4,S4` (até 4 pares; `""` = sem picagem).
- Calculado (minutos): efetivoCalculado, faltaCalculada, extraCalculado, extraPrimeiraHora, extraRestantesHoras, atrasoManha,
  atrasoAlmoco, atrasoTotal, pausaManhaReal, excessoPausaManha, almocoReal, e as flags picagemIncompleta, trabalhouMenosDe8h,
  alertaAtraso, alertaPausa, alertaMenosHoras.
- **Horário copiado** no momento do cálculo: horasNormaisDia, horarioEntradaPrevisto, horarioSaidaPrevisto,
  duracaoAlmocoPrevistaMin, limiarExtraMin (fixa o passado; só muda ao recalcular).
- Camada do RH: `classificacaoFalta`, `feriasMeioDia`, `faltaManualMin`, `extra1ManualMin`, `extra2ManualMin`, `tipoRH`,
  `estado` (por_rever | validado | conflito | excluido), `observacoesRH`, `manual` (dia aberto à mão), `isEdited`, `validadoRH`.
- Específicos da importação (desaparecem com picagens nativas): tipoOriginal, *Importado, justificacaoOriginal, rawData, hasConflict, divergenciaEfetivo.

**BancoMovimento**: employeeId, data, tipo (deposito | levantamento | acerto), minutos, recordId (dia ligado), batchId, origem
(`picagem-extra` | `compensacao` | `manual`), descricao, dataRegisto, validadeAte.

**Alert**: tipo, severity (error|warning|info), descricao, data, employeeId, recordId, batchId, resolvido, dataHora.
**EditLog**: recordId, campo, valorAnterior, valorNovo, dataHora, utilizadorLocal, motivo (existe mas o programa não chegou a gravar nada).
**Settings**: pares chave/valor (JSON). Ver §3.10.

---

## 5. Regras de cálculo do dia (`calcularDia`)

Entrada: as 8 picagens, o horário do trabalhador e o efetivo importado (use 0 quando não existe). Saída: tudo em minutos.
**O código é a verdade; `testes/casos-de-teste.json` confirma-o.**

1. **Pares**: (E1,S1), (E2,S2), (E3,S3), (E4,S4). Só conta um par com entrada **e** saída e saída > entrada.
2. **Picagem incompleta** = número **ímpar** de picagens. Só se assinala; nunca se adivinha qual falta. O período sem par **não conta**.
3. **Efetivo bruto** = soma da duração dos pares. O **almoço nunca** entra nem desconta (é o tempo entre pares).
4. **Pausa da manhã** = tempo parado **antes do almoço**, decidido pelo **relógio**: contam os intervalos entre pares cujo regresso
   é ≤ à hora de início de almoço prevista. Sem hora de almoço e com mais de um intervalo, o mais longo é o almoço e os anteriores são pausas.
   `excessoPausaManha = max(0, pausa − permitida)`; **`efetivo = efetivoBruto + min(pausa, permitida)`**
   (a pausa a que tem direito conta como trabalho).
5. **Almoço real** = tempo parado total − pausa da manhã. **Só informativo.**
6. **Atraso de manhã** = `max(0, E1 − (entradaPrevista + toleranciaEntrada))`.
7. **Atraso de almoço**: com início e fim de almoço previstos, procura uma saída (S1–S3) a ±60 min do início previsto e uma entrada
   (E2–E4) a ±60 min do fim previsto; atraso = `max(0, duração − (prevista + toleranciaRegresso))`. Sem horas de almoço, usa-se o maior intervalo.
8. **Extra**: `excedente = efetivo − horasNormais`. **Se `excedente ≥ limiar`, o extra é o excedente inteiro**; abaixo do limiar é 0.
   `extraPrimeiraHora = min(extra, 60)`; `extraRestantesHoras = max(0, extra − 60)`.
9. **Falta** = `max(0, horasNormais − efetivo)`. Um dia sem picagens tem falta = 8h.
10. **Flags**: `trabalhouMenosDe8h = efetivo < normais && efetivo > 0`; `alertaAtraso`; `alertaPausa`; `divergenciaEfetivo` (só com efetivo importado).

**Extra efetivo** (o que se conta, mostra e exporta): `extra1 = extra1ManualMin ?? extraPrimeiraHora`,
`extra2 = extra2ManualMin ?? extraRestantesHoras`. Um valor manual **0 ignora** essa hora. Use `extraEfetivo()` em todos os totais.

Exemplos (MaxLac): dia normal → 480; entrada 08:45 → atraso 10 e falta 15; almoço de 90 min → atraso de almoço 25;
saída 18:10 → extra 40; excedente de 10 → extra 0; excedente de 130 → 60 + 70; 3 picagens → incompleta. (Todos em `testes/`.)

---

## 6. Regras de gestão (`codigo-js/gestao/regrasGestao.js`)

### 6.1 Dia útil / não útil
Não útil: **sábado, domingo**, tipo "folga"/"feriado", ou data na lista de **feriados**. Em dia não útil: falta mostrada = 0 e
**os extras não entram** no resumo.

### 6.2 Classificação da falta
Valores: *não aplicável* ("Ignorar"), justificada não paga, justificada paga, injustificada, atraso, férias, formação, serviço externo,
comercial, compensação (banco), D.H. Extra.
**Classificação efetiva** (quando o RH não escolheu), por ordem: manual → **férias** (tipo "férias") → dia não útil = ignorar →
trabalhador **comercial** = comercial → falta > 0 = **injustificada** → ignorar.
**Falta mostrada** = 0 em dia não útil e nas classificações ignorar/férias/comercial/D.H. Extra/compensação; nas restantes, `faltaManualMin ?? faltaCalculada`.

### 6.3 Férias
Dia completo = horas normais do dia; **meio dia** = metade e conta **0,5 dia**. **Contam mesmo em feriado, folga ou fim de semana.**
No resumo as férias aparecem em dias (ex.: "2,5d") com a lista dos dias.

### 6.4 D.H. Extra
Em dia útil, a falta de um dia "D.H. Extra" **não conta como falta** e é **descontada do extra +1h total** (pode ficar negativo).
O extra da 1ª hora não é tocado. É a versão simples do banco de horas (sem saldo entre períodos).

### 6.5 Banco de horas
- **Saldo = soma dos movimentos** (nunca se guarda o saldo): depósito `+`, levantamento `−`, acerto `±`.
- **→ Banco** num dia com extra: guarda `N` minutos (até ao extra do dia) e **deixa de os pagar**; tira primeiro do extra +1h e só depois da
  1ª hora, gravando os novos valores manuais de extra (`dividirDepositoExtra`). Há **um depósito por dia** (volta a carregar → atualiza).
  **Repor** apaga o depósito e limpa os valores manuais.
- **Compensação** (classificar um dia): cria **um levantamento** = `max(0, horasNormais − efetivo)` desse dia; mudar de classificação apaga-o.
- Movimentos manuais na página do Banco (depósito com validade opcional, levantamento, acerto ±).
- **Avisos que não bloqueiam**: levantar mais do que o saldo; acréscimo (depósitos) acima de 120 min/dia, 3000 min (50h)/semana (segunda a domingo),
  9000 min (150h)/ano; depósitos a caducar em 30 dias; já caducados. Validade por defeito: 0 meses = sem validade.
- **Por período**: saldo inicial + entradas − saídas = saldo final (usado no resumo mensal).
- Legal: ver `estudo-banco-de-horas.md` (banco **individual** revogado em 2019; só por convenção coletiva ou grupal; validar com o contabilista).

### 6.6 Estados e revisão
`por_rever` → `validado` (clique no selo). `conflito` e `excluido` também podem ser validados ("já vi e está bem").
Todo o dia editado à mão fica com `isEdited`.

### 6.7 Resumo mensal (`resumoMensal`)
Por trabalhador **ativo** no período (e lote/empresa escolhidos): **Férias** (dias gozados + lista), **Faltas** (justificada paga,
justificada não paga, injustificada), **Formação** (horas), **Horas extra** (Extra 1 e Extra 2) e, se existirem movimentos no período,
**Banco de horas** (entradas, saídas, saldo). "Dia completo" = falta ≥ horas normais (mostra só o nº do dia); parcial mostra a data e
as horas (ex.: `31/07/2026 (04:00)`). Atraso, serviço externo, comercial, compensação e D.H. Extra não têm coluna. Ordenado por nome.

### 6.8 Abrir dias
Cria dias **em branco** para um trabalhador num intervalo (dentro do período), **sem duplicar** os dias que ele já tem
(em qualquer lote); sábados/domingos opcionais. Cada dia fica `manual`, `por_rever`, com falta de 8h até ser classificado ou preenchido,
e entra nos totais como qualquer outro. *Serve para quando o relógio falha e o trabalhador fica sem nenhuma linha.*
Funções: `listarDias`, `planearAbertura`, `criarDiaEmBranco`.

### 6.9 Alertas realmente gerados
Existem 14 tipos de etiqueta, mas **só estes são criados**: **conflito** (erro), **divergência de efetivo** (aviso; só com máquina),
**menos de 8h** (aviso; não em conflito), **picagem incompleta** (aviso), **sem empresa** (aviso; lote sem empresa).
Os restantes só têm texto (sem picagem, extra elevado, falta pendente, horário por configurar, atraso de manhã/almoço, excesso de pausa)
e ficam por implementar se forem desejados. O "limite de alerta de extra" (120 min) existe nas Configurações mas **nenhum alerta o usa**.

---

## 7. Exportação Excel
Ficheiro `Resumo_Picagens_<início>_a_<fim>.xlsx`, com as folhas:
1. **Resumo Global** (totais gerais);
2. **Resumo por Trabalhador** (efetivo, falta, extra, 1ª hora extra, extra +1h, dias < 8h, atrasos, conflitos);
3. **Detalhe Diário** (cada dia com picagens, valores, estado, editado, observações);
4. **Alertas**; 5. **Alterações Manuais**; 6. **Por Classificar** (trabalhadores sem empresa);
7. **Banco de Horas** (saldo por trabalhador e extrato), só se houver movimentos.
Durações em `HH:MM`.

---

## 8. Configurações e valores por defeito
Período 26→25; horas normais 480; pausa 15; tolerâncias 5/5 (nas empresas); limiar 15; limite de alerta de extra 120;
banco: 120 min/dia, 3000/semana, 9000/ano, validade 0 meses; feriados: lista de datas.

---

## 9. Cuidados e limitações (para não herdar surpresas)

- **Definições de cálculo "por defeito" não funcionam como parece:** período, horas normais, pausa, tolerâncias e limiar das Configurações
  **não são lidos pelo cálculo**. Os valores reais vêm da **empresa** (para trabalhadores novos) e do **trabalhador** (para cada dia).
  Só os **feriados** e os valores do banco de horas são lidos. Na implementação nova, decidir de onde vêm.
- **O cálculo assume que o turno acaba no mesmo dia.** Uma saída anterior à entrada (turno que passa da meia-noite) é ignorada. Se
  houver turnos noturnos, acrescentar essa regra.
- **Só 4 pares (8 picagens) por dia.** O que exceder fica por tratar.
- **Dia não útil por texto:** o código compara o texto do dia ("Sábado"/"Domingo"). Na reimplementação, calcular a partir da data.
- **Backup JSON sem banco de horas:** o backup/restauro atual não grava os movimentos do banco.
- **Eliminar lote** apaga picagens e alertas, mas **deixa os movimentos do banco** ligados a esses dias (ficam órfãos).
- A classificação por defeito de um dia útil com falta é **injustificada**: se o RH não classificar, vai assim para o resumo.
- Empresas fixas no código (MaxLac, Alumitérmica, Desconhecida).
- Mudar o horário de um trabalhador **recalcula** os seus dias (o "Guardar" já recalcula), mas o horário copiado em cada dia fixa o passado até se recalcular.
- O atraso de almoço usa uma janela de ±60 min; manter igual para obter os mesmos números e só mudar depois de validar.
- Dados pessoais (RGPD): trabalhadores, horários e picagens são dados pessoais; PINs só com hash.

---

## 10. Ordem de implementação sugerida
1. Copiar `codigo-js/` e passar os dois testes.
2. Guardar horário por trabalhador (e por empresa) e **dias** com picagens; chamar `calcularDia` ao registar/alterar.
3. Ecrã de **Picagens** do RH: edição de horas, classificação, estado, ações em bloco, totais; **Abrir dias**.
4. **Resumo mensal** + impressão + exportação Excel.
5. **Banco de horas** (último; ainda sem uso real).
6. Alertas e auditoria (quem alterou o quê).

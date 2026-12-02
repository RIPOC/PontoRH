# Atualizar o PontoRH para a versão 1.1.0

Ficheiro do instalador: `release\PontoRH Setup 1.1.0.exe` (≈ 116 MB)

## O que traz de novo
- **Abrir dias** (Picagens): cria dias em branco para qualquer trabalhador, mesmo que a máquina não tenha registado nada.
- **Novo trabalhador** (menu Colaboradores) e **Eliminar trabalhador** (só se não tiver registos).
- **Importação sem número de funcionário**: o programa associa cada nome a um trabalhador existente, mostra a tabela
  "Trabalhadores sem número no ficheiro" e só importa depois de confirmar. Corrige o problema do ficheiro
  `Ponto_MAXLAC_Novembro_2026.xlsx` (nomes repetidos / trabalhadores só parcialmente preenchidos).
- **Eliminar lote** importado por engano (em "Importações anteriores").
- **Proteção dos dados na atualização**: cópia de segurança automática ao abrir a primeira vez com cada versão nova.

## Passos no outro PC

1. **Copie o instalador** para o outro PC (pen USB, OneDrive, rede…).
2. **Feche o PontoRH** se estiver aberto (também na bandeja / Gestor de Tarefas).
3. **Faça uma cópia manual da base de dados** (segurança extra, 30 segundos):
   - Prima `Windows + R`, escreva `%APPDATA%\picagens-rh` e prima Enter.
   - Copie o ficheiro `pontorh.db` para um local seguro (ex.: ambiente de trabalho).
   - Se a pasta `picagens-rh` não existir, procure `%APPDATA%\PontoRH`.
4. **Execute `PontoRH Setup 1.1.0.exe`** por cima da instalação existente:
   - Não desinstale antes. O instalador atualiza a versão atual e mantém a pasta de instalação.
   - Se aparecer o aviso do Windows SmartScreen ("O Windows protegeu o seu PC"), clique em
     **Mais informações → Executar mesmo assim** (o instalador não está assinado digitalmente).
5. **Abra o PontoRH** e confirme que os dados estão lá (trabalhadores, lotes, picagens).
   - Na barra lateral, o indicador da base de dados mostra o caminho do ficheiro em uso.
     Deve ser o mesmo que usava antes.

## Cópias de segurança
- O programa guarda uma cópia automática em `%APPDATA%\picagens-rh\copias-de-seguranca`
  (ficheiro `pontorh-v1.1.0-<data>.db`) na primeira abertura com esta versão. Ficam as 5 mais recentes.
- **Para repor uma cópia:** feche o PontoRH, copie o `.db` desejado para `%APPDATA%\picagens-rh`
  e renomeie-o para `pontorh.db` (substituindo o atual).

## Se, ao abrir, os dados aparecerem vazios
1. Feche o PontoRH.
2. Verifique as pastas `%APPDATA%\picagens-rh` e `%APPDATA%\PontoRH`: a que tem o `pontorh.db` maior (vários MB) é a dos seus dados.
3. Copie o `pontorh.db` (a cópia do passo 3) para a pasta que o programa está a usar e abra de novo.
   (O programa já escolhe automaticamente a pasta com dados quando a sua está vazia.)

## Se a importação de Novembro já tinha sido gravada com erros
1. **Importações anteriores** → **Eliminar** o lote de Novembro com problemas.
2. Colaboradores: elimine os trabalhadores duplicados/criados por engano (ex.: "Tiago" repetido) com
   **Eliminar trabalhador** (só disponível quando não têm registos).
3. Importe de novo `Ponto_MAXLAC_Novembro_2026.xlsx`: na tabela **Trabalhadores sem número no ficheiro**
   confirme a quem pertence cada nome (as sugestões a amarelo exigem confirmação) e só então confirme a importação.
4. Para dias sem registos (máquina avariada), use **Abrir dias** nas Picagens.

## Desinstalar (se algum dia for preciso)
Definições do Windows → Aplicações → PontoRH → Desinstalar. Os dados em `%APPDATA%\picagens-rh` **não** são apagados.

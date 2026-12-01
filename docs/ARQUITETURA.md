# Arquitetura — Automação Woodstock

> **O que o sistema faz hoje:** coleta. A banda preenche a ficha e manda as fotos; o sistema
> guarda, mostra no painel e entrega em `.zip` e em PDF. **Não** gera arte e **não** publica no
> Instagram — isso existe no código, desligado, e está descrito em
> [O motor de artes, que foi apagado](#o-motor-de-artes-que-foi-apagado).

## Como o sistema se divide

**Google Apps Script é o sistema inteiro.** Fica hospedado nos servidores do Google, roda com o
computador desligado, e faz tudo o que o painel de coleta precisa: receber a inscrição, guardar as
fotos no Drive, mandar o e-mail de aviso, servir a tela de inscrição e o painel, montar os `.zip`
e gerar os relatórios em PDF.

**GitHub Actions continua no repositório, com um papel só:** a conferência diária, que pergunta se
as ferramentas da oficina ainda funcionam. A oficina de artes está desativada.

## Quem faz o quê

| Peça | Serviço | Custo | Limite relevante |
|---|---|---|---|
| Tela de inscrição | Apps Script (HTML servido pelo próprio sistema) | R$0 | — |
| Banco de dados | Google Sheets | R$0 | 10 milhões de células |
| Arquivos | Google Drive | R$0 | 15 GB da conta |
| Cérebro, gatilhos, painel, e-mails, zip, PDF | Google Apps Script | R$0 | 90 min de execução/dia, 20 mil chamadas externas/dia |
| Conferência diária das ferramentas | GitHub Actions (repositório público) | R$0 | minutos ilimitados em repositório público |

Nenhum item pede cartão de crédito e nenhum vira pago depois.

## O caminho de uma inscrição

1. A banda abre a tela de inscrição, preenche e escolhe as fotos. **No navegador dela**, cada
   imagem é decodificada e encolhida antes de subir — o servidor nunca recebe foto de câmera
   inteira.
2. Antes de enviar, abre a tela de conferência: todos os dados, a data por extenso, e as fotos e a
   logo como imagem.
3. O servidor valida de novo — nenhuma regra vive só no navegador —, cria a pasta
   `PROGRAMACOES/DDMES_banda/RECEBIDOS/`, guarda os arquivos, escreve a linha na planilha e manda o
   e-mail *"Nova banda inscrita"*.
4. Fim do caminho automático. O que vem depois é a dona do bar abrindo o painel.

## As peças do código

| Arquivo | O que guarda |
|---|---|
| `00_Config.gs` | nomes das abas, situações e os ajustes da configuração |
| `01_Instalacao.gs` | `instalar()`: cria planilha, pastas, gatilhos e implanta |
| `02_Gatilho.gs` | recebe a inscrição, valida, cria pastas, grava a linha |
| `04_Agenda.gs` | a situação de cada inscrição: cancelar, reprovar |
| `07_Api.gs` | a porta de fora (`doGet`/`doPost`) |
| `08_Util.gs` | planilha, log, escape, e o reconhecimento de formato de imagem |
| `10_Painel.gs` | o painel: carregar, corrigir, excluir, zip, relatório, limpezas |
| `11_Inscricao.gs` | a tela de inscrição do lado do servidor |
| `12_Fotos.gs` | as fotos e a logo: achar, miniaturizar, baixar, empacotar |
| `Inscricao.html` | a tela que a banda vê |
| `Painel.html` | a tela que a dona do bar vê |

## Decisões e o porquê

**Por que a tela de inscrição não é o Google Forms.** A conta é pessoal, não Workspace: nela o
Google não deixa criar campo de envio de arquivo e, onde deixa, obriga quem responde a ter conta
Google e estar logado. Isso barraria bandas. A tela própria aceita anexo de qualquer pessoa, sem
login.

**Por que a miniatura da foto é buscada pelo servidor, e não pelo navegador.** O painel roda dentro
de uma moldura isolada do Apps Script, que não leva a sessão do Google junto. Pedir
`drive.google.com/thumbnail` de dentro dela devolve um redirecionamento e aparece o quadrado de
imagem quebrada. O servidor pede a miniatura com o próprio crachá do script e manda o conteúdo
pronto.

**Por que uma viagem por banda, e não por foto.** O primeiro conserto buscava cada miniatura
separada e o painel levava mais de dez segundos para abrir. Hoje é uma busca por banda, com o
resultado guardado.

**Por que a miniatura do relatório é pedida com tamanho.** `getThumbnail()` devolve até 1600 pixels
de lado. Um relatório de nove bandas saía com 15,7 MB e levava 86 segundos. Pedindo `=s320` na
mesma chamada: 761 KB e 19 segundos.

**Por que o relatório separa pela data de inscrição.** Num painel de coleta, o que se presta contas
é o que chegou no período. Um show de janeiro, inscrito em novembro, é trabalho de novembro.

**Por que a pasta do zip leva o @ e não o nome.** Quem recebe o zip vai fazer a arte e postar, e é
pelo @ que se marca a banda. Nome tem acento, espaço e barra, e duas bandas podem se chamar quase
igual.

**Por que a capa do relatório é clara.** O conversor de PDF do Google escurece toda cor clara em
cerca de um terço — branco sai cinza-chumbo. Com capa escura, o texto saía ilegível.

**Por que a imagem passa por um caminho só no navegador.** Havia dois — um desenhava a prévia, o
outro lia os bytes para enviar — e em 30/11/2026 uma banda real ficou presa entre eles: a prévia
aparecia e o envio falhava. No Android, foto vinda do Google Fotos ou de "Recentes" é um atalho que
serve para desenhar e não garante os bytes depois. Hoje o passo que falhava não existe.

**Por que nada é apagado por tempo.** Regra do bar: dado de banda sai do painel só pela mão de quem
administra. Cada uma das três formas de apagar exige a chave **e** uma palavra escrita
(`EXCLUIR`, `APAGAR TUDO`, `APAGAR AS PASTAS`), tudo vai para a lixeira do Drive, e há um teste que
falha se alguém criar uma faxina automática mais tarde.

**Por que o repositório é público.** Minutos de execução ilimitados no GitHub Actions; privado teria
teto de 2.000 min/mês com risco de cobrança. Nenhum segredo mora no repositório: tokens e chaves
ficam nas propriedades do projeto Apps Script e nos segredos do GitHub, e o arquivo de credenciais
está no `.gitignore`.

## O motor de artes, que foi apagado

Em 01/12/2026 o motor de artes e a publicação saíram do código, a pedido do bar. Com eles foram
embora `05_Instagram.gs`, `03_Legendas.gs`, `06_Rotinas.gs`, as rotinas de relógio, a oficina em
`worker/`, o gerador em `gerador/`, o fluxo do GitHub que produzia arte e as artes publicadas no
site público.

**Como se soube o que podia sair:** a lista não foi feita no olho. O próprio código foi lido para
montar o mapa de quem chama quem, a partir das três portas que existem — a página de inscrição, o
painel e a API — e só o que nenhuma delas alcança foi apagado. E, para provar que nada mudou, o
comportamento do servidor e as duas telas foram gravados antes e depois e comparados: a página
pública saiu com zero pixels diferentes.

Ficou um teste que falha se qualquer nome do motor, qualquer endereço da Meta ou uma chamada nova
para fora reaparecer no código.

O sistema não guarda mais nenhuma chave da Meta. Tirar o aplicativo de dentro do Instagram e do
Facebook é feito nas contas, e o caminho está em [OPERACAO.md](OPERACAO.md).

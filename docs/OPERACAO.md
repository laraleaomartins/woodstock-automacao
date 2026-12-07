# Como usar no dia a dia

> **O que este sistema é hoje.** Um **painel de coleta**: a banda preenche a ficha e manda as
> fotos, e você baixa tudo para fazer as artes fora do sistema.
>
> Até 30/11/2026 ele também gerava as artes e publicava no Instagram sozinho. Isso foi
> **apagado** do código em 01/12/2026 — ver o fim deste documento. Se você
> encontrar neste repositório um texto falando de artes prontas, aprovação de peças ou
> calendário de publicação, é dessa época.

## O caminho normal

1. A banda preenche a ficha e manda as fotos.
2. Você recebe um e-mail: *"Nova banda inscrita"*.
3. Você abre o painel, confere os dados e baixa o que precisa.
4. A arte é feita fora do sistema.

É isso. Não há espera, não há aprovação, não há fila.

## O que a banda preenche

Tudo é obrigatório, **menos o logotipo**. Os campos que dependem de uma marcação — o nome da
banda homenageada e o perfil coautor — são exigidos só depois que a caixa é marcada.

| Campo | Observação |
| --- | --- |
| Nome da banda ou artista | Como deve aparecer na arte |
| Telefone (WhatsApp) | |
| Data e horário do show | O horário é a hora de subir ao palco |
| @ do Instagram | É por ele que as pastas do .zip são nomeadas |
| ~~Valor do couvert~~ | **Não se preenche mais.** O valor é um só, do bar, e a página mostra |
| **É tributo?** | Marcando, pede a qual banda |
| **Publicar como colaboração?** | Marcando, pede **um** perfil coautor |
| Fotos | Até 4 |
| Logotipo | Opcional |

### Duas telas que existem para evitar erro

**Um aviso em destaque, no alto:** o que for digitado sai impresso na arte do jeito que foi
digitado. Nome com letra trocada, @ errado ou dia e mês invertidos não são pegos por sistema
nenhum, e a arte já está pronta quando alguém nota.

**Uma conferência antes de enviar.** Clicar em "Enviar inscrição" não envia: abre uma janela com
tudo que foi preenchido — inclusive **as fotos e a logo, como imagem** —, e dois caminhos:
"Voltar e corrigir" ou "Está certo, enviar".

A data aparece ali **por extenso**: *"domingo, 20 de dezembro de 2026"*. No formato do
computador, `2026-01-12` e `2026-12-01` são quase iguais, e trocar dia por mês é o erro mais
fácil de cometer e o mais caro de descobrir.

### O couvert não é mais pergunta

Desde 07/12/2026 o valor é **um só, igual para todos os shows**, e quem diz qual é o bar. Na
página ele aparece como um ingresso amarelo, e não como campo: campo parece coisa que se pode
trocar, e a banda ficaria tentando.

**Quem grava o valor é o servidor**, não a página. Se alguém mandar outro valor por fora, ele é
ignorado — a página é pública e qualquer um pode mandar o que quiser para a porta de entrada.

**Para trocar o valor**, mude a linha `COUVERT_FIXO` na aba CONFIG da planilha. A página passa a
mostrar o novo valor assim que alguém a abrir, sem publicar nada.

**As inscrições já gravadas não mudam, e isso vale para qualquer regra nova.** O que a banda
preencheu é o que foi combinado com ela; corrigir por trás é mudar um combinado sem avisar quem
está do outro lado. Regra nova vale da mudança em diante. Uma correção pontual, quando for mesmo
o caso, se faz no lápis daquele campo, no painel.

## O endereço que vai para as bandas

```
laraleaomartins.github.io/woodstock-automacao
```

É esse que entra no convite em PDF e é esse que se manda no WhatsApp. Ele abre a **mesma página**
de inscrição, servida pelo site do bar em vez do Google.

**Por que não o endereço do Google.** A página servida pelo Apps Script só abre direito para quem
**não está logado em mais de uma conta Google**. Com duas contas, o Google reescreve o endereço
para apontar para uma delas e devolve *"não foi possível abrir o arquivo"* — foi o que apareceu no
celular do bar em 01/12/2026. A banda que recebe isso desiste, e ninguém fica sabendo: não chega
inscrição e não chega reclamação.

O endereço curto também cabe numa linha (o do Google tem 124 letras e quebra no WhatsApp) e pode
ser ditado no telefone. E se um dia o endereço do sistema mudar, muda-se **um arquivo** e todo
convite já enviado continua valendo.

**Depois de mexer na página de inscrição**, publique a versão nova no site:

```
node ferramentas/publicar_pagina.mjs "<endereço do sistema, o que termina em /exec>"
```

Trocar a pasta do Drive no painel **não** exige publicar de novo: a página vai buscar os ajustes
atuais toda vez que abre.

## O painel

Um endereço só, que abre no celular também. O link completo, com a chave no fim, chega no e-mail
de instalação — guarde como favorito. **Quem tiver esse link entra no painel**, então ele não
deve ir para grupo nem ficar aberto numa tela que outras pessoas veem.

Três abas: **Inscrições**, **Agenda dos shows** e **Histórico**.

### A pasta das artes prontas

Um cartão no alto do painel, com o endereço da pasta do Drive onde as artes ficam quando prontas.
É a única coisa do painel que a banda vê.

Cadastrado, ele aparece para ela em dois lugares da página de inscrição: **grande, na tela de
"inscrição recebida"**, com o pedido de copiar e salvar e um botão que copia — é o único instante
em que ela está com atenção inteira no que o sistema diz, porque logo depois fecha a página — e
**discreto no alto da página**, como segunda via para quem fechou sem salvar.

Em branco, a página não fala do Drive. O endereço precisa começar com `https://`: colado sem isso,
ele abre uma página de erro no celular e a banda conclui que as artes não existem.

### Cada inscrição

**A ficha**, agrupada por assunto — o show, contato, entrada, recebido. Cada dado é um bloco, e
**o bloco inteiro é o botão de copiar**: clicar copia aquele dado. Há também um "Copiar tudo",
que monta a ficha inteira para colar numa conversa.

O "Copiar tudo" deixa de fora **telefone, fotos e a data da inscrição**. A ficha costuma ir para
alguém de fora: o telefone de quem se inscreveu não precisa viajar junto, e "3 fotos · com logo"
não diz nada a quem recebe. Os três continuam copiáveis um a um.

Cada campo tem um **lápis** para corrigir ali mesmo. Um @ digitado errado pela banda se conserta
no painel, sem abrir a planilha.

**Os arquivos enviados**, com a logo marcada por um selo e sobre fundo claro — ela quase sempre é
PNG transparente e sumiria no escuro. Cada arquivo tem o seu **Baixar**.

**As ações**, em três pesos: a principal em destaque, as de apoio discretas, e as destrutivas por
último e em vermelho.

- **Baixar tudo (fotos e logo)** — um `.zip` com os arquivos daquela banda.
- **Abrir as fotos no Drive** — vai direto à pasta onde elas estão, não ao invólucro do show.
- **Corrigir data ou hora**
- **Cancelar** ou **Excluir esta inscrição** — ver [Apagar](#apagar-dados) abaixo.

### Concluído

Cada banda tem uma caixa **Concluído** ao lado do nome. Quem marca é quem mexe no painel, quando o
trabalho daquele show já estiver feito — a banda não vê isso e não é avisada. Toda inscrição nasce
desmarcada, e marcar não muda mais nada: não cancela, não apaga e não mexe em arquivo.

O cartão marcado fica mais apagado na lista, para o que ainda falta saltar aos olhos de quem rola.

**O mesmo sim-ou-não filtra três coisas:** a lista na tela, o `.zip` e o relatório em PDF. Em cada
um há uma caixinha com três respostas — todos, só o que falta, só os concluídos. "Limpar tudo"
zera também essas três, porque um filtro esquecido ligado esconde banda de quem está prestando
contas.

### Os filtros

Independentes, e podem ser usados sozinhos ou juntos: **banda ou artista**, **data da inscrição**
e **data do show**. Cada um na sua caixa, com um "×" que limpa só ele.

### Baixar várias bandas de uma vez

**Baixar bandas em .zip**, com um intervalo de datas de inscrição. Vem uma **pasta por banda**,
cada uma com as fotos, a logo e um `dados.txt` com a ficha.

**A pasta leva o @ da banda, não o nome.** Quem recebe o zip vai fazer a arte e postar, e é pelo
@ que se marca a banda e se confere o perfil. Nome tem acento, espaço e barra, e duas bandas
podem se chamar quase igual.

### Relatórios em PDF

**Semanal, mensal, trimestral** — e um **intervalo escolhido à mão**, de tal data até tal data.

Eles separam pela **data de inscrição**, não pela do show: num painel de coleta, o que se presta
contas é o que **chegou** no período. Um show de janeiro, inscrito em novembro, é trabalho de
novembro.

No intervalo à mão, as duas pontas são opcionais — só a inicial é "daquele dia para cá", só a
final é "até aquele dia". O dia final entra inteiro, até 23:59: quem escreve "até 30 de novembro"
está contando com o dia 30.

O relatório traz a capa com os números do período, a tabela das bandas, e uma página por banda
com a ficha e as fotos em miniatura. Medido: 9 bandas dão 16 páginas e cerca de 600 KB.

**A capa é clara, e não escura.** Não é gosto: o conversor de PDF do Google escurece toda cor
clara em cerca de um terço — branco sai cinza-chumbo —, e a capa escura saía ilegível.

## Apagar dados

**Nada sai do painel por tempo.** Não existe faxina automática, e há um teste que falha se
alguém criar uma. Dado de banda só some quando você manda.

Três maneiras, todas exigindo a chave **mais uma palavra escrita**:

| O que apaga | Palavra | O que leva junto |
| --- | --- | --- |
| Uma inscrição | `EXCLUIR` | a linha e a pasta da banda, para a lixeira |
| A base inteira | `APAGAR TUDO` | todas as linhas e todas as pastas |
| As pastas sem uso | `APAGAR AS PASTAS` | só subpastas mortas; as fotos ficam |

A última tem **dois modos**: sem a palavra, ela só **conta** o que apagaria, sem tocar em nada.

Tudo vai para a **lixeira do Drive**, onde o Google guarda 30 dias.

## Os arquivos no Drive

```
WOODSTOCK-ARTES/
├── CONFIGURACOES/
├── PROGRAMACOES/
│   └── 23JAN_os-blankas/
│       └── RECEBIDOS/     as fotos e a logo como a banda enviou
├── Exportações/           os .zip gerados pelo painel
└── LOGS/
```

Cada show tinha mais quatro subpastas — ARTES-FEED, ARTES-STORIES, LEGENDAS e AGENDAMENTOS —, só
preenchidas pelo motor de artes e pela publicação. Em 30/11/2026 foram 48 delas para a lixeira, e
**elas não são mais criadas**. Se o motor voltar, voltam sozinhas.

Os originais nunca são apagados nem alterados.

## Por que o formulário não é o Google Forms

A conta Google do Woodstock é pessoal, não é Workspace. Nela o Google **não deixa criar campo de
envio de arquivo** no Forms — e, mesmo onde deixa, obriga quem responde a ter conta Google e
estar logado para anexar. Isso barraria bandas.

A página de inscrição foi feita dentro do próprio sistema: aceita anexo de qualquer pessoa, sem
login, e encolhe as fotos no navegador antes de enviar.

O formulário do Google chegou a ser criado na instalação e **não deve ser usado** — não tem os
campos de foto. Pode apagar.

### Como a foto é preparada antes de subir

Por **um caminho só**: a imagem é decodificada por um endereço temporário e sai pela tela de
desenho do navegador.

Isso foi um conserto, não uma escolha de estilo. Havia dois caminhos — um para mostrar a prévia,
outro para ler e enviar —, e em 30/11/2026 uma banda real não conseguiu se inscrever: a prévia
aparecia e o envio falhava com *"Não consegui ler 1001716395.jpg"*. No Android, foto escolhida do
Google Fotos, de pasta na nuvem ou da aba "Recentes" vem como um atalho que serve para desenhar e
não garante os bytes depois.

Quando ainda assim falha, a mensagem ensina: escolher a foto pela Galeria, ou baixá-la antes. E
há uma segunda tentativa automática, porque a falha é intermitente.

## Quando algo dá errado

**A banda diz que não consegue enviar.** Peça o print da mensagem. Se falar em não conseguir ler
um arquivo, oriente a escolher a foto pela Galeria em vez de Recentes.

**O painel abre com cara antiga.** O Google serve a versão nova com alguns minutos de atraso e o
navegador guarda a anterior. Recarregue.

**Uma foto não aparece no painel.** O painel busca as miniaturas pelo próprio sistema, não pelo
Drive. Se aparecer um aviso em texto no lugar da imagem, ele diz o que houve.

## Manutenção

**A conferência diária** roda às 8h20 e pergunta uma coisa só: as ferramentas ainda funcionam?
Quando falha, o GitHub manda e-mail. A primeira coisa a olhar é a lista de versões que ela
imprime — comparando com o dia anterior, a biblioteca que mudou aparece sozinha.

**Para publicar uma mudança no sistema**, é preciso que o `clasp` esteja conectado à conta Google
dona do script. Se ele for usado por outro projeto, a conta troca e o envio passa a ser recusado
com *"caller does not have permission"*; o conserto é `npx clasp login` e escolher a conta certa.

## O motor de artes, que não existe mais

Até 30/11/2026 este sistema também gerava as seis artes de cada show e publicava no Instagram
sozinho. Em 01/12/2026 tudo isso **foi apagado do código**, a pedido do bar: saíram 79 funções de
arte, legenda, calendário e publicação, a oficina de imagens, o gerador dos layouts e as artes
antigas que ficavam num site público.

Se algum dia precisar voltar, está inteiro no histórico do repositório — o commit chama-se
"Limpeza: o motor de artes, o Instagram e o Facebook saem do sistema".

### O que o sistema guarda hoje

Só o que o painel usa: a chave do painel, o endereço da planilha, o da pasta raiz no Drive e o do
formulário antigo do Google. **Nenhuma chave da Meta.** As que existiam foram apagadas em
01/12/2026.

### O que ainda depende de você, nas suas contas

O sistema não tem mais como falar com o Instagram. Mas o aplicativo que foi criado lá continua
cadastrado na sua conta até você tirar, e isso é feito entrando na conta:

| Onde | O que fazer |
| --- | --- |
| Instagram, no celular | Configurações › **Aplicativos e sites** › remover *Woodstock Agenda* |
| Facebook | Configurações › **Integrações empresariais** › remover o que aparecer do bar |
| developers.facebook.com | **Meus aplicativos** › *Woodstock Agenda* › Configurações › Excluir |
| GitHub | github.com/settings/personal-access-tokens › apagar o acesso do Woodstock |

A conta profissional do Instagram e a Página do Facebook do bar **não precisam ser desfeitas** —
elas são suas e servem para o bar, não para este sistema.

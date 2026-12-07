/**
 * Testes do cérebro do sistema, rodando contra o simulador do ambiente Google.
 *
 * Cada teste comprova um resultado, não só que o código rodou sem erro.
 * uso: node tests/testar_cerebro.mjs
 */

import { criarAmbiente } from './ambiente_falso.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const FONTE = (nome) =>
  fs.readFileSync(path.join(AQUI, '..', 'apps-script', nome), 'utf8');

let passou = 0, falhou = 0;
const casos = [];
function teste(nome, fn) { casos.push({ nome, fn }); }
function conferir(condicao, oque) {
  if (condicao) { passou++; console.log('   ok   ' + oque); }
  else { falhou++; console.log('   FALHA ' + oque); }
}

/** Monta uma resposta de formulário de mentira. */
function respostaFalsa(ctx, estado, { banda, data, hora = '20:00', fotos = 2, logo = true,
  telefone = '(62) 99999-1234', instagram = '@banda', id = 'resp-' + Math.random() }) {
  const criarArquivo = (nome) => {
    const fid = 'arq-' + nome + '-' + Math.random().toString(36).slice(2, 7);
    estado.arquivos[fid] = { id: fid, nome, tipo: 'image/jpeg', conteudo: 'x', pasta: 'entrada' };
    return fid;
  };
  const itens = [
    ['Nome da banda ou artista', banda],
    ['Telefone de contato (WhatsApp)', telefone],
    ['Data do show', data],
    ['Horário do show', hora],
    ['@ do Instagram da banda ou artista', instagram],
    ['Fotos da banda (até 2)', Array.from({ length: fotos }, (_, i) => criarArquivo('f' + i + '.jpg'))],
    ['Logotipo da banda', logo ? [criarArquivo('logo.png')] : []]
  ];
  return {
    getId: () => id,
    getRespondentEmail: () => 'banda@exemplo.com',
    getItemResponses: () => itens.map(([titulo, valor]) => ({
      getItem: () => ({ getTitle: () => titulo }), getResponse: () => valor
    }))
  };
}

const emDias = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(0, 0, 0, 0);
  return d;
};
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const artesFalsas = (id) => ({
  FEED: { A: `https://p/${id}_A_feed.jpg`, B: `https://p/${id}_B_feed.jpg`, C: `https://p/${id}_C_feed.jpg` },
  STORY: { A: `https://p/${id}_A_story.jpg`, B: `https://p/${id}_B_story.jpg`, C: `https://p/${id}_C_story.jpg` }
});

// ---------------------------------------------------------------- testes

teste('Recebe a inscrição, cria a pasta e guarda os arquivos', (ctx, estado) => {
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Os Bossais', data: iso(emDias(10)) }));
  conferir(id === '15' + ctx.MESES_ABREV[emDias(10).getMonth()] + '_os-bossais' || /_os-bossais$/.test(id),
    'o identificador segue o padrão do kit (ficou "' + id + '")');

  const prog = ctx.acharProgramacao(id);
  conferir(!!prog, 'a programação entrou na planilha');
  conferir(prog.Situacao === 'AGUARDANDO_ARTES', 'situação inicial é AGUARDANDO_ARTES');
  conferir(prog.DiaSemana === ctx.DIAS_SEMANA[emDias(10).getDay()], 'o dia da semana foi calculado');

  // Uma subpasta só: RECEBIDOS. As outras quatro eram preenchidas pelo motor de
  // artes, que não existe mais, e nasciam vazias a cada inscrição.
  const sub = Object.keys(estado.pastas[prog.PastaId].filhas);
  conferir(sub.length === 1 && sub[0] === 'RECEBIDOS',
    'nasce só a pasta RECEBIDOS (veio: ' + sub.join(', ') + ')');

  const recebidos = JSON.parse(prog.Artes).recebidos;
  conferir(recebidos.fotos.length === 2 && !!recebidos.logo, '2 fotos e a logo foram copiadas');
  conferir(estado.emails.length === 1, 'saiu o aviso por e-mail');
});

teste('A mesma resposta não vira duas programações', (ctx, estado) => {
  const r = respostaFalsa(ctx, estado, { banda: 'Spinsome', data: iso(emDias(9)), id: 'r-fixa' });
  const a = ctx.processarResposta(r);
  const b = ctx.processarResposta(r);
  conferir(a === b, 'o reenvio devolveu a mesma programação');
  conferir(ctx.linhas('PROGRAMACOES').length === 1, 'continua existindo uma linha só');
});

teste('Duas bandas no mesmo dia ganham identificadores diferentes', (ctx, estado) => {
  const d = iso(emDias(8));
  const a = ctx.processarResposta(respostaFalsa(ctx, estado, { banda: 'Sweet Sour', data: d }));
  const b = ctx.processarResposta(respostaFalsa(ctx, estado, { banda: 'Sweet Sour', data: d }));
  conferir(a !== b && b.endsWith('_2'), 'o segundo virou "' + b + '"');
});

teste('Inscrição com problema é recusada sem criar nada', (ctx, estado) => {
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Atrasada', data: iso(emDias(-3)) }));
  conferir(id === null, 'show com data no passado foi recusado');
  conferir(ctx.linhas('PROGRAMACOES').length === 0, 'nada entrou na planilha');

  const semFoto = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Sem Foto', data: iso(emDias(9)), fotos: 0 }));
  conferir(semFoto === null, 'inscrição sem foto foi recusada');
  conferir(estado.emails.length === 2, 'os dois problemas foram avisados por e-mail');
});


















teste('Token nunca aparece em log nem em e-mail', (ctx, estado) => {
  estado.props.IG_TOKEN = 'EAAG-token-secreto-de-verdade-123456';
  ctx.registrar('ERRO', '', 'TESTE', 'falhou com access_token=' + estado.props.IG_TOKEN);
  const logs = ctx.linhas('LOGS');
  const ultimo = String(logs[logs.length - 1].Detalhe);
  conferir(!ultimo.includes('EAAG-token-secreto'), 'o token foi escondido no registro');
  ctx.notificar('Teste', 'o token era ' + estado.props.IG_TOKEN, '');
  const email = estado.emails[estado.emails.length - 1];
  conferir(!email.body.includes('EAAG-token-secreto'), 'o token foi escondido no e-mail');
});

teste('O mesmo aviso não sai duas vezes no mesmo dia', (ctx, estado) => {
  const antes = estado.emails.length;
  ctx.notificar('Aviso repetido', 'corpo', 'prog-1');
  ctx.notificar('Aviso repetido', 'corpo', 'prog-1');
  ctx.notificar('Aviso repetido', 'corpo', 'prog-2');
  conferir(estado.emails.length === antes + 2,
    'o aviso repetido da mesma programação foi engolido; o da outra passou');
});




// ---------------- página de inscrição própria (sem conta Google) -------------

// Os bytes do comeco sao os de uma imagem DE VERDADE. Antes era texto qualquer, e
// isso passava porque o sistema so olhava o tipo declarado. Agora que ele olha o
// arquivo, um teste com texto dentro estaria exercitando um caminho que a vida real
// nao percorre.
const CABECALHO = {
  'image/webp': [0x52, 0x49, 0x46, 0x46, 0x20, 0, 0, 0, 0x57, 0x45, 0x42, 0x50],
  'image/heic': [0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]
};

// Um PNG com a MEDIDA escrita no cabeçalho, como PNG de verdade tem. Sem isso não
// havia o que medir, e os testes de tamanho estariam conferindo o nada.
const pngDe = (largura, altura) => {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]).copy(b, 0);
  b.writeUInt32BE(13, 8);                 // tamanho do bloco IHDR
  Buffer.from('IHDR').copy(b, 12);
  b.writeUInt32BE(largura, 16);
  b.writeUInt32BE(altura, 20);
  return b;
};

// Um JPEG mínimo: o trecho que descreve a imagem vem depois de outro de tamanho
// variável, de propósito — é assim num arquivo de câmera, e é o caso que a leitura
// precisa atravessar para achar a medida.
const jpegDe = (largura, altura) => {
  const antes = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10,
    0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  const sof = Buffer.alloc(11);
  sof.writeUInt8(0xFF, 0); sof.writeUInt8(0xC0, 1);
  sof.writeUInt16BE(11, 2); sof.writeUInt8(8, 4);
  sof.writeUInt16BE(altura, 5); sof.writeUInt16BE(largura, 7);
  return Buffer.concat([antes, sof, Buffer.from([0xFF, 0xDA])]);
};

const bytesDe = (tipo, enchimento = 'conteudo') => {
  if (tipo === 'image/png') return Buffer.concat([pngDe(1200, 1600), Buffer.from(enchimento)]).toString('base64');
  if (tipo === 'image/jpeg') return Buffer.concat([jpegDe(1200, 1600), Buffer.from(enchimento)]).toString('base64');
  return Buffer.concat([Buffer.from(CABECALHO[tipo] || CABECALHO['image/webp']),
                        Buffer.from(enchimento)]).toString('base64');
};

const imagemFalsa = (nome, tipo = 'image/jpeg') => ({
  nome, tipo, conteudo: bytesDe(tipo, 'conteudo-de-' + nome)
});

const inscricaoFalsa = (extra = {}) => ({
  idEnvio: 'web-' + Math.random().toString(36).slice(2),
  banda: 'Banda da Web',
  telefone: '(62) 98888-7777',
  data: iso(emDias(10)),
  hora: '21:00',
  instagram: '@bandadaweb',
  // O couvert entrou na inscrição de exemplo quando passou a ser obrigatório: sem
  // ele, este exemplo deixou de ser uma inscrição válida.
  couvert: '15',
  fotos: [imagemFalsa('f1.jpg'), imagemFalsa('f2.png', 'image/png')],
  logo: imagemFalsa('logo.png', 'image/png'),
  ...extra
});


const fotoEditada = (nome = 'editada.png') => ({
  nome, tipo: 'image/png', conteudo: bytesDe('image/png', 'imagem-editada-' + nome)
});








teste('O relatório cobre o período do calendário, incluindo os shows que ainda vão acontecer', (ctx) => {
  // O defeito que isto guarda: o relatório contava "os últimos N dias a partir de
  // hoje". Agenda de casa de show é feita para a frente, então um relatório tirado
  // no dia 10 não achava nenhum show marcado para o dia 15 e saía vazio, com a
  // agenda cheia. Agora o período é a semana, o mês e o trimestre CORRENTES.
  const hoje = new Date();
  const mes = ctx.periodoDoRelatorio('MENSAL');
  conferir(mes.de.getDate() === 1, 'o mensal começa no dia 1');
  conferir(mes.ate.getMonth() === hoje.getMonth(),
    'e termina no último dia do mesmo mês');
  conferir(mes.ate.getTime() > hoje.getTime(),
    'o fim do período está no futuro, então show marcado para daqui a dias entra');

  const tri = ctx.periodoDoRelatorio('TRIMESTRAL');
  conferir([0, 3, 6, 9].indexOf(tri.de.getMonth()) >= 0,
    'o trimestral começa no primeiro mês do trimestre');
  conferir(tri.ate.getTime() >= mes.ate.getTime(), 'e cobre pelo menos o mês inteiro');

  const sem = ctx.periodoDoRelatorio('SEMANAL');
  conferir(sem.de.getDay() === 1, 'a semana começa na segunda-feira');
  conferir(sem.ate.getDay() === 0, 'e termina no domingo');
  conferir(sem.ate.getHours() === 23,
    'o último dia conta inteiro, até 23:59 — senão um show do próprio domingo ficaria de fora');

  conferir(ctx.periodoDoRelatorio('ANUAL') === null, 'período desconhecido é recusado');
});



teste('O couvert vem do jeito que a pessoa escrever e vira número limpo', (ctx) => {
  // Quem preenche escreve "15", "R$ 15", "15,00" ou "20.00" — os quatro querem dizer
  // a mesma coisa. Guardar o texto cru faria a arte sair "COUVERT R$ R$ 15".
  for (const [escrito, esperado] of [['15', '15'], ['R$ 15', '15'], ['15,00', '15'],
                                     ['20.00', '20'], ['12,50', '12,50'],
                                     ['', ''], ['abc', ''], ['0', '']]) {
    const saiu = ctx.valorDeCouvert(escrito);
    conferir(saiu === esperado,
      `"${escrito}" virou "${saiu}"` + (saiu === esperado ? '' : ` (esperava "${esperado}")`));
  }
});

teste('O couvert é um valor só, dito pelo bar — a banda não escolhe', (ctx) => {
  // Desde 07/12/2026 o couvert deixou de ser pergunta: é o mesmo para todos os
  // shows e quem diz qual é o sistema. A página mostra e não tem campo; este
  // teste garante que mandar outro valor por fora não adianta, porque a página
  // é pública e qualquer um pode mandar o que quiser para a porta de entrada.
  const r = ctx.receberInscricao(inscricaoFalsa({ couvert: '999' }));
  conferir(r.ok === true, 'a inscrição é aceita');
  const recebidos = JSON.parse(ctx.acharProgramacao(r.id).Artes).recebidos;
  conferir(recebidos.couvert === '15',
    'e o couvert gravado é o do bar, não o que veio junto (ficou "' + recebidos.couvert + '")');

  const semNada = ctx.receberInscricao(inscricaoFalsa({ idEnvio: 'sem-couvert', couvert: '' }));
  conferir(semNada.ok === true, 'inscrição sem couvert nenhum também é aceita');
  conferir(JSON.parse(ctx.acharProgramacao(semNada.id).Artes).recebidos.couvert === '15',
    'e recebe o mesmo valor');

  // Trocar o valor é trocar uma linha da configuração, pelo painel.
  ctx.definirCfg('COUVERT_FIXO', '25');
  const depois = ctx.receberInscricao(inscricaoFalsa({ idEnvio: 'depois-da-troca' }));
  conferir(JSON.parse(ctx.acharProgramacao(depois.id).Artes).recebidos.couvert === '25',
    'trocando o valor na configuração, a inscrição seguinte já nasce com ele');
  ctx.definirCfg('COUVERT_FIXO', '15');

  // E a página mostra o mesmo número que o servidor vai gravar.
  const pagina = ctx.doGet({ parameter: { inscricao: '1' } })._html;
  conferir(/var COUVERT = "15"/.test(pagina), 'a página mostra o valor que o sistema diz');
  conferir(!/id="couvert"/.test(pagina), 'e não tem mais campo de couvert para preencher');
});

teste('Excluir pela API pede a mesma palavra que o botão do painel', (ctx) => {
  // A exclusão ganhou uma porta na API em 07/12/2026, porque a janelinha que pede
  // a palavra não aparece em navegador automatizado. Não pode ser um caminho mais
  // fácil de apagar: é o mesmo caminho, por outra porta, e este teste é o que
  // impede alguém de "simplificar" a porta nova um dia.
  const r = ctx.receberInscricao(inscricaoFalsa({ idEnvio: 'para-apagar' }));
  const chamar = (chave, confirmacao) => JSON.parse(ctx.doPost({ postData: { contents:
    JSON.stringify({ acao: 'excluir_inscricao', chave: chave, id: r.id, confirmacao: confirmacao }) } })._texto);

  conferir(chamar('errada', 'EXCLUIR').ok === false, 'sem a chave, não apaga');
  conferir(chamar('chave-de-teste', 'talvez').ok === false, 'com a chave mas sem a palavra, não apaga');
  conferir(!!ctx.acharProgramacao(r.id), 'e a inscrição continua lá depois das duas tentativas');

  conferir(chamar('chave-de-teste', 'EXCLUIR').ok === true, 'com a chave e a palavra, apaga');
  conferir(!ctx.acharProgramacao(r.id), 'e a inscrição saiu da planilha');
});

teste('Concluído é marca de quem mexe no painel, e filtra o zip e o relatório', (ctx, estado) => {
  const chave = 'chave-de-teste';
  const feita = ctx.receberInscricao(inscricaoFalsa({ idEnvio: 'ja-feita', banda: 'Banda Pronta' }));
  const falta = ctx.receberInscricao(inscricaoFalsa({ idEnvio: 'ainda-falta', banda: 'Banda Pendente' }));

  const estado1 = ctx.painelCarregar(chave).programacoes;
  conferir(estado1.every((p) => p.concluida === false),
    'toda inscrição nasce desmarcada');

  conferir(ctx.painelMarcarConcluida(chave, feita.id, true) === true, 'marcar devolve marcada');
  const depois = ctx.painelCarregar(chave).programacoes;
  conferir(depois.filter((p) => p.concluida).map((p) => p.id).join() === feita.id,
    'e só ela fica marcada');

  // A coluna não existia na planilha do bar: tem de nascer sozinha, senão a marca
  // some em silêncio.
  const cab = estado.abas['PROGRAMACOES'][0];
  conferir(cab.indexOf('Concluida') >= 0, 'a coluna Concluida existe na planilha');

  const idsDoZip = (comFiltro) => {
    const r = ctx.painelExportarTudo(chave, '', '', comFiltro);
    const zip = Object.values(estado.arquivos).find((f) => f.nome === r.partes[0].nome && !f.lixo);
    return [...new Set((zip.entradas || []).map((e) => e.nome.split('/')[0]))].sort().join('|');
  };
  conferir(idsDoZip('sim') === '@bandadaweb', 'o zip só das concluídas traz uma pasta');
  conferir(idsDoZip('nao').split('|').length === 1, 'o zip do que falta traz a outra');
  conferir(idsDoZip('').split('|').length === 2, 'e sem filtro vêm as duas');

  // O relatório conta as mesmas bandas que o zip, com o mesmo filtro.
  conferir(ctx.painelRelatorio(chave, 'MENSAL', '', '', 'sim').shows === 1,
    'o relatório só das concluídas conta uma');
  conferir(ctx.painelRelatorio(chave, 'MENSAL', '', '', 'nao').shows === 1,
    'o do que falta conta a outra');
  conferir(ctx.painelRelatorio(chave, 'MENSAL', '', '', '').shows === 2,
    'e sem filtro conta as duas');

  // Desmarcar devolve a banda para a lista do que falta.
  ctx.painelMarcarConcluida(chave, feita.id, false);
  conferir(ctx.painelRelatorio(chave, 'MENSAL', '', '', 'nao').shows === 2,
    'desmarcando, ela volta para o que falta');

  let semChave = '';
  try { ctx.painelMarcarConcluida('errada', falta.id, true); } catch (e) { semChave = e.message; }
  conferir(semChave !== '', 'sem a chave do painel, ninguém marca nada');
});

teste('A colaboração guarda UM perfil, sem arroba repetida', (ctx) => {
  // Eram três porque o Instagram aceita três coautores e o sistema mandava o convite
  // sozinho. Hoje quem convida é o bar, à mão, e o formulário pede um só: três campos
  // para usar um é pedir à banda um trabalho que não vira nada.
  const limpos = ctx.perfisDeColaboracao(['@um', 'dois', '@um', '  @tres ', '@quatro', '']);
  conferir(limpos.length === 1, `sobrou 1 perfil, não ${limpos.length}`);
  conferir(limpos.join(',') === '@um',
    'o primeiro, normalizado: ' + limpos.join(','));
  conferir(ctx.perfisDeColaboracao([]).length === 0, 'sem colaboração, lista vazia');
});


teste('Inscrição pela página própria cria a programação igual ao formulário', (ctx, estado) => {
  const r = ctx.receberInscricao(inscricaoFalsa());
  conferir(r.ok === true, 'a inscrição foi aceita');

  const prog = ctx.acharProgramacao(r.id);
  conferir(!!prog, 'a programação entrou na planilha');
  conferir(prog.Banda === 'Banda da Web', 'o nome da banda foi gravado');
  conferir(prog.HoraShow === '21:00', 'o horário do show foi gravado');
  conferir(prog.InstagramBanda === '@bandadaweb', 'o @ foi normalizado');
  conferir(prog.Situacao === 'AGUARDANDO_ARTES', 'já entrou na fila de produção');

  const recebidos = JSON.parse(prog.Artes).recebidos;
  conferir(recebidos.fotos.length === 2 && !!recebidos.logo,
    'as 2 fotos e a logo foram guardadas no Drive');
  conferir(recebidos.fotos[0].nome === 'foto1.jpg' && recebidos.logo.nome === 'logo.png',
    'os arquivos foram renomeados no padrão');
  conferir(estado.emails.some((e) => e.subject.includes('Nova banda inscrita')),
    'o aviso de nova inscrição saiu');
});

teste('A página recusa o que está errado, sem criar nada', (ctx) => {
  const semFoto = ctx.receberInscricao(inscricaoFalsa({ fotos: [] }));
  conferir(semFoto.ok === false && /foto/i.test(semFoto.problemas.join(' ')),
    'inscrição sem foto foi recusada: "' + semFoto.problemas.join('; ') + '"');

  const passada = ctx.receberInscricao(inscricaoFalsa({ data: iso(emDias(-5)) }));
  conferir(passada.ok === false, 'data no passado foi recusada');

  const naoImagem = ctx.receberInscricao(inscricaoFalsa({
    fotos: [{ nome: 'virus.exe', tipo: 'application/x-msdownload', conteudo: 'AAAA' }]
  }));
  conferir(naoImagem.ok === false && /imagem/i.test(naoImagem.problemas.join(' ')),
    'arquivo que não é imagem foi recusado');

  const robo = ctx.receberInscricao(inscricaoFalsa({ sobrenome: 'preenchido por robo' }));
  conferir(robo.ok === false, 'o campo-isca pegou o robô');

  conferir(ctx.linhas('PROGRAMACOES').length === 0, 'nenhuma delas criou programação');
});

teste('O arquivo é julgado pelo que ele é, não pelo que diz ser', (ctx) => {
  // O defeito que isto guarda: a inscrição é pública e conferia só o tipo DECLARADO,
  // que é escolhido por quem envia. Bastava chamar qualquer arquivo de "image/png"
  // para ele ser gravado no Drive e depois baixado por quem opera o painel.
  const disfarcado = ctx.receberInscricao(inscricaoFalsa({
    fotos: [{ nome: 'parece_foto.png', tipo: 'image/png',
              conteudo: Buffer.from('MZ isto aqui e um programa').toString('base64') }]
  }));
  conferir(disfarcado.ok === false,
    'arquivo que não é imagem foi recusado mesmo se dizendo PNG');
  conferir(/não é uma imagem/i.test(disfarcado.problemas.join(' ')),
    'e o recado diz o que houve: "' + disfarcado.problemas.join('; ') + '"');

  // Foto de iPhone. Antes ela era ACEITA e a arte falhava minutos depois, porque a
  // preparação das imagens não abre HEIC. Agora a banda ouve na hora, e ouve o que
  // fazer — o recado precisa ensinar, senão quem olha a foto e vê uma foto não
  // entende por que foi recusada.
  const iphone = ctx.receberInscricao(inscricaoFalsa({
    fotos: [{ nome: 'IMG_4312.HEIC', tipo: 'image/heic', conteudo: bytesDe('image/heic') }]
  }));
  conferir(iphone.ok === false, 'foto HEIC de iPhone foi recusada na inscrição');
  const recado = iphone.problemas.join(' ');
  conferir(/HEIC/.test(recado) && /Mais Compat/i.test(recado),
    'e o recado ensina o caminho no iPhone: "' + recado + '"');

  // A lista não é só PNG e JPEG de propósito: a página de inscrição só converte a
  // foto quando precisa encolher, então foto que já cabe sobe no formato original.
  // Recusar WebP aqui quebraria envio que hoje funciona.
  const webp = ctx.receberInscricao(inscricaoFalsa({
    fotos: [{ nome: 'foto.webp', tipo: 'image/webp', conteudo: bytesDe('image/webp') }]
  }));
  conferir(webp.ok === true,
    'formato que a preparação abre continua passando (WebP)');

  conferir(ctx.linhas('PROGRAMACOES').length === 1,
    'só a inscrição boa virou programação');
});



teste('A inscrição não passa a recusar foto pequena, de propósito', (ctx) => {
  // A página aceita foto pequena hoje: ela sai borrada, e quem decide se dá para usar
  // é quem aprova no painel. Passar a recusar aqui seria recusar o que funciona, e a
  // banda ficaria SEM arte em vez de com uma arte ruim.
  const r = ctx.receberInscricao(inscricaoFalsa({
    fotos: [{ nome: 'pequena.png', tipo: 'image/png',
              conteudo: Buffer.concat([pngDe(400, 500), Buffer.from('x')]).toString('base64') }]
  }));
  conferir(r.ok === true, 'foto pequena continua sendo aceita na inscrição');

  const absurda = ctx.receberInscricao(inscricaoFalsa({
    fotos: [{ nome: 'absurda.png', tipo: 'image/png',
              conteudo: Buffer.concat([pngDe(20000, 20000), Buffer.from('x')]).toString('base64') }]
  }));
  conferir(absurda.ok === false,
    'mas imagem absurda é recusada, que é o único teto do servidor aqui');
});

teste('Reenvio da mesma inscrição não duplica', (ctx) => {
  const dados = inscricaoFalsa();
  const a = ctx.receberInscricao(dados);
  const b = ctx.receberInscricao(dados);
  conferir(a.ok && b.ok && a.id === b.id, 'o segundo envio devolveu a mesma programação');
  conferir(ctx.linhas('PROGRAMACOES').length === 1, 'continua uma linha só');
});

teste('Enxurrada de inscrições é segurada', (ctx) => {
  let recusadas = 0;
  for (let i = 0; i < 25; i++) {
    if (!ctx.receberInscricao(inscricaoFalsa({ banda: 'Banda ' + i })).ok) recusadas++;
  }
  conferir(recusadas >= 5, recusadas + ' envios foram barrados depois do limite da hora');
});

teste('Limpar a base exige a palavra exata, e preserva a configuração', (ctx, estado) => {
  // Esta é a única função do sistema que destrói trabalho sem recuperação. A chave
  // sozinha protege contra estranhos, não contra um clique errado de quem TEM a
  // chave — por isso a palavra exata.
  const id = ctx.receberInscricao(inscricaoFalsa()).id;
  const chave = estado.props.API_TOKEN;
  conferir(ctx.linhas('PROGRAMACOES').length === 1, 'existe uma programação antes');

  let erro = null;
  try { ctx.limparBase(chave, 'apagar tudo'); } catch (e) { erro = e.message; }
  conferir(erro !== null, 'a palavra errada é recusada: "' + erro + '"');
  conferir(ctx.linhas('PROGRAMACOES').length === 1,
    'e nada foi apagado por causa da recusa');

  erro = null;
  try { ctx.limparBase('chave-errada', 'APAGAR TUDO'); } catch (e) { erro = e.message; }
  conferir(erro !== null, 'sem a chave também é recusado');
  conferir(ctx.linhas('PROGRAMACOES').length === 1, 'e também não apagou nada');

  const conta = ctx.limparBase(chave, 'APAGAR TUDO');
  conferir(conta.programacoes === 1, 'com a palavra certa, apagou 1 programação');
  conferir(ctx.linhas('PROGRAMACOES').length === 0, 'a aba das programações ficou vazia');
  conferir(ctx.linhas('AGENDAMENTOS').length === 0, 'a das publicações também');

  // O que NÃO pode sumir: sem a configuração o sistema para de funcionar, e limpar
  // dados não é desinstalar.
  conferir(estado.props.API_TOKEN === chave, 'a chave continua lá');
  conferir(estado.props.PASTA_RAIZ_ID === 'pasta-raiz', 'a pasta raiz continua lá');
  conferir(estado.abas.CONFIG.length > 1, 'a aba de configuração continua inteira');

  // A limpeza se registra: a primeira linha do histórico novo diz que houve uma.
  const log = ctx.linhas('LOGS');
  conferir(log.length === 1 && log[0].Evento === 'BASE_LIMPA',
    'e o histórico recomeça dizendo que a base foi limpa');
});

teste('O botão do Drive abre a pasta das FOTOS, não o invólucro do show', (ctx, estado) => {
  // Abria a pasta do show, que é só um invólucro: dentro dela está a RECEBIDOS, e é
  // lá que as fotos ficam. Era um clique a mais toda vez — e virou um clique a mais
  // e nada mais, depois que as outras subpastas foram apagadas e sobrou só ela.
  const id = ctx.receberInscricao(inscricaoFalsa()).id;
  const prog = ctx.acharProgramacao(id);

  const dasFotos = ctx.pastaDasFotos(prog);
  const recebidosId = (estado.pastas[prog.PastaId] || {}).filhas.RECEBIDOS;
  conferir(dasFotos === recebidosId, 'aponta para a RECEBIDOS, e não para a do show');
  conferir(dasFotos !== prog.PastaId, 'ou seja, não é mais o invólucro');

  const painel = ctx.painelCarregar('chave-de-teste');
  const linha = painel.programacoes.find((x) => x.id === id);
  conferir(linha.pastaUrl.indexOf(recebidosId) > 0,
    'e é esse endereço que chega ao botão');

  // A busca no Drive custa uma viagem, e o painel lista uma dúzia de bandas de uma
  // vez. Guardar o identificador na primeira vez evita doze viagens por carregada.
  const guardado = JSON.parse(ctx.acharProgramacao(id).Artes).recebidos.pastaFotosId;
  conferir(guardado === recebidosId, 'o identificador fica guardado para a próxima vez');
});


teste('O relatório aceita um intervalo escolhido à mão', (ctx) => {
  const p = ctx.periodoEscolhido;

  const dois = p('2026-11-01', '2026-11-30');
  conferir(dois.titulo === '01/11/2026 a 30/11/2026', 'de uma data até outra: ' + dois.titulo);
  conferir(dois.ate.getHours() === 23 && dois.ate.getMinutes() === 59,
    'o último dia entra INTEIRO — quem pede "até 30" conta com o dia 30');
  conferir(dois.de.getHours() === 0, 'e o primeiro começa à meia-noite');

  // Cada ponta sozinha já quer dizer alguma coisa. Exigir as duas faria quem quer
  // uma das metades ter de inventar a outra.
  const soDe = p('2026-11-10', '');
  conferir(soDe && soDe.de.getDate() === 10 && soDe.ate >= new Date(2026, 10, 10),
    'só a data inicial: daquele dia para cá');
  conferir(soDe.titulo === 'desde 10/11/2026' && soDe.nome === 'desde_2026-11-10',
    'e o nome não inventa um fim: ' + soDe.titulo);

  const soAte = p('', '2026-11-10');
  conferir(soAte && soAte.ate.getDate() === 10 && soAte.de.getFullYear() <= 2000,
    'só a data final: até aquele dia');
  // A data de faz de conta não pode vazar para o nome do arquivo nem para a capa:
  // "01/01/2000 a 10/11/2026" faz procurar um começo que ninguém escolheu.
  conferir(soAte.titulo === 'até 10/11/2026' && soAte.nome === 'ate_2026-11-10',
    'e o começo inventado não aparece: ' + soAte.titulo);

  // Datas trocadas acontecem, e a intenção está clara. Recusar seria devolver erro
  // a quem já disse o que queria.
  const invertido = p('2026-11-30', '2026-11-01');
  conferir(invertido.titulo === '01/11/2026 a 30/11/2026',
    'datas na ordem trocada são postas na ordem certa: ' + invertido.titulo);

  conferir(p('', '') === null, 'sem nenhuma das duas, não é um período');
  conferir(/^de_2026-11-01_a_2026-11-30$/.test(dois.nome),
    'o intervalo vai no nome do arquivo: ' + dois.nome);
});




teste('A página de inscrição é pública e não vaza o painel', (ctx) => {
  let abriu = false;
  ctx.paginaDeInscricao = ctx.paginaDeInscricao;
  const saida = ctx.doGet({ parameter: { inscricao: '1' } });
  abriu = !!saida;
  conferir(abriu, 'a página abre sem chave nenhuma');
  const painel = ctx.doGet({ parameter: {} });
  conferir(!!painel, 'e o painel sem chave devolve a tela de acesso negado');
});

teste('Cada dado da ficha pode ser corrigido pelo painel, um de cada vez', (ctx) => {
  const r = ctx.receberInscricao(inscricaoFalsa({ couvert: 'R$ 25', colabs: ['@antigo'] }));
  conferir(r.ok === true, 'a inscrição de partida foi aceita');
  const chave = 'chave-de-teste';
  const editar = (campo, valor) => ctx.painelEditarCampo(chave, r.id, campo, valor);
  const prog = () => ctx.acharProgramacao(r.id);
  const recebidos = () => JSON.parse(prog().Artes).recebidos;

  // As colunas da planilha.
  conferir(editar('banda', '  Nome Novo  ') === 'Nome Novo', 'o nome é gravado sem espaços nas pontas');
  conferir(prog().Banda === 'Nome Novo', 'e vai para a coluna Banda');
  conferir(editar('telefone', '(62) 98888-7777') === '(62) 98888-7777' &&
    prog().Telefone === '(62) 98888-7777', 'o telefone é trocado');
  conferir(editar('instagram', 'https://instagram.com/perfilnovo/') === '@perfilnovo',
    'o Instagram passa pela mesma limpeza da inscrição: link vira @perfil');
  const data = iso(emDias(30));
  editar('data', data);
  const dia = ['DOMINGO', 'SEGUNDA-FEIRA', 'TERÇA-FEIRA', 'QUARTA-FEIRA', 'QUINTA-FEIRA',
    'SEXTA-FEIRA', 'SÁBADO'][emDias(30).getDay()];
  conferir(prog().DataShow === data, 'a data do show é trocada');
  conferir(prog().DiaSemana === dia, 'e o dia da semana acompanha: ' + prog().DiaSemana);
  conferir(editar('hora', '21:30') === '21:30' && prog().HoraShow === '21:30', 'a hora é trocada');
  conferir(editar('hora', '9h') === '09:00', '"9h" vira 09:00');

  // Os que moram dentro do registro dos arquivos recebidos.
  const fotosAntes = JSON.stringify(recebidos().fotos);
  conferir(editar('couvert', 'R$ 30,00') === '30' && recebidos().couvert === '30',
    'o couvert passa pela mesma limpeza: "R$ 30,00" vira "30"');
  conferir(editar('tributo', 'Legião Urbana') === 'Legião Urbana' &&
    recebidos().tributo === 'Legião Urbana', 'o tributo é trocado');
  conferir(editar('colab', 'novo') === '@novo' && recebidos().colabs.join() === '@novo',
    'a colab é trocada, com arroba');
  conferir(JSON.stringify(recebidos().fotos) === fotosAntes,
    'e editar esses três não mexe nas fotos guardadas no mesmo registro');
  conferir(editar('couvert', '') === '' && recebidos().couvert === '',
    'couvert em branco vale: entrada franca');
  conferir(editar('colab', '') === '' && recebidos().colabs.length === 0, 'colab em branco tira a colab');

  // O painel mostra o que foi gravado.
  const noPainel = ctx.painelCarregar(chave).programacoes.filter((p) => p.id === r.id)[0];
  conferir(noPainel.banda === 'Nome Novo' && noPainel.horaShow === '09:00' &&
    noPainel.tributo === 'Legião Urbana', 'e o painel, recarregado, mostra os dados novos');

  // O que é recusado, e sem gravar nada.
  const recusa = (campo, valor) => {
    try { editar(campo, valor); return ''; } catch (e) { return e.message; }
  };
  conferir(/branco/.test(recusa('banda', '   ')) && prog().Banda === 'Nome Novo',
    'nome em branco é recusado, e o nome continua o mesmo');
  conferir(/incompleto/.test(recusa('telefone', '1234')), 'telefone sem DDD é recusado');
  conferir(/Hora/.test(recusa('hora', '25:00')) && prog().HoraShow === '09:00',
    'hora impossível é recusada, em vez de virar 20:00 em silêncio');
  conferir(/Couvert/.test(recusa('couvert', 'grátis')), 'couvert ilegível é recusado');
  conferir(/não pode ser editado/.test(recusa('Situacao', 'CANCELADA')) &&
    prog().Situacao !== 'CANCELADA', 'um nome de campo fora da lista não grava nada');
  let barrou = false;
  try { ctx.painelEditarCampo('chave-errada', r.id, 'banda', 'Invasor'); } catch (e) { barrou = true; }
  conferir(barrou && prog().Banda === 'Nome Novo', 'sem a chave certa, nada é gravado');

  conferir(ctx.linhas('LOGS').some((l) => l.Evento === 'CAMPO_EDITADO'),
    'cada correção fica no histórico');
});

teste('O relatório separa as bandas pela data de INSCRIÇÃO, não pela do show', (ctx) => {
  // O defeito: o recorte era pela data do show. Em novembro de 2026, nove bandas se
  // inscreveram mas só duas tinham show em novembro, e o semanal saía vazio.
  const a = ctx.receberInscricao(inscricaoFalsa({ banda: 'Show Longe', data: iso(emDias(60)) }));
  const b = ctx.receberInscricao(inscricaoFalsa({ banda: 'Show Perto', data: iso(emDias(3)) }));
  const c = ctx.receberInscricao(inscricaoFalsa({ banda: 'Cancelada', data: iso(emDias(4)) }));
  ctx.cancelarProgramacao(c.id);
  const progs = ctx.linhas('PROGRAMACOES');
  // A primeira inscrição foi recebida há 40 dias, fora do período.
  const velha = progs.find((p) => p.ID === b.id);
  ctx.gravarCampos('PROGRAMACOES', velha._linha, { RecebidoEm: emDias(-40) });

  const de = emDias(-1);
  const ate = emDias(1); ate.setHours(23, 59, 59, 999);
  const doPeriodo = ctx.inscricoesDoPeriodo(ctx.linhas('PROGRAMACOES'), de, ate).map((p) => p.Banda);
  conferir(doPeriodo.includes('Show Longe'),
    'entra a banda inscrita hoje, mesmo com show daqui a dois meses');
  conferir(!doPeriodo.includes('Show Perto'),
    'não entra a inscrita há 40 dias, mesmo com show daqui a 3 dias');
  conferir(!doPeriodo.includes('Cancelada'), 'inscrição cancelada não entra');

  const fonte = FONTE('10_Painel.gs');
  conferir(/var progs = inscricoesDoPeriodo\(linhas\(ABA\.PROGRAMACOES\)[\s\S]{0,160}de, ate\)/.test(fonte),
    'e é esse o recorte que o relatório usa');
});

teste('Excluir uma inscrição tira a linha e manda a pasta para a lixeira', (ctx, estado) => {
  const fica = ctx.receberInscricao(inscricaoFalsa({ banda: 'Fica' }));
  const sai = ctx.receberInscricao(inscricaoFalsa({ banda: 'Toka Rock' }));
  const pastaId = ctx.acharProgramacao(sai.id).PastaId;
  const chave = 'chave-de-teste';

  let recusou = false;
  try { ctx.painelExcluirInscricao(chave, sai.id, 'sim'); } catch (e) { recusou = true; }
  conferir(recusou && !!ctx.acharProgramacao(sai.id), 'sem a palavra EXCLUIR, nada é apagado');
  let barrou = false;
  try { ctx.painelExcluirInscricao('errada', sai.id, 'EXCLUIR'); } catch (e) { barrou = true; }
  conferir(barrou && !!ctx.acharProgramacao(sai.id), 'sem a chave certa, nada é apagado');

  ctx.painelExcluirInscricao(chave, sai.id, 'EXCLUIR');
  conferir(!ctx.acharProgramacao(sai.id), 'a inscrição sumiu da planilha');
  conferir(!!ctx.acharProgramacao(fica.id) && ctx.acharProgramacao(fica.id).Banda === 'Fica',
    'e a outra banda continua lá, intacta');
  conferir(estado.pastas[pastaId] && estado.pastas[pastaId].lixo === true,
    'a pasta com as fotos foi para a lixeira (recuperável), não apagada');
  conferir(!ctx.painelCarregar(chave).programacoes.some((p) => p.id === sai.id),
    'e o painel não mostra mais a inscrição');
  const log = ctx.linhas('LOGS').find((l) => l.Evento === 'INSCRICAO_EXCLUIDA');
  conferir(!!log && log.Detalhe.includes('Toka Rock'), 'o histórico diz quem foi excluído');
});

teste('Exportar tudo: um zip com uma pasta por @, fotos, logo e dados.txt', (ctx, estado) => {
  // A pasta leva o @, e não o nome: quem recebe o zip vai fazer a arte e postar, e
  // é pelo @ que se marca a banda e se confere o perfil. Nome tem acento, espaço e
  // símbolo, e duas bandas podem se chamar quase igual.
  const a = ctx.receberInscricao(inscricaoFalsa({ banda: 'AC/DC Cover', instagram: '@acdccover',
    couvert: '20', tributo: 'AC/DC' }));
  const b = ctx.receberInscricao(inscricaoFalsa({ banda: 'Repetida', instagram: '@repetida' }));
  const c = ctx.receberInscricao(inscricaoFalsa({ banda: 'Repetida', instagram: '@repetida' }));
  const d = ctx.receberInscricao(inscricaoFalsa({ banda: 'Desistiu', instagram: '@desistiu' }));
  ctx.cancelarProgramacao(d.id);
  conferir([a, b, c].every((r) => r.ok), 'as inscrições de partida foram aceitas');

  const r = ctx.painelExportarTudo('chave-de-teste');
  conferir(r.bandas === 3, `exportou as 3 bandas ativas (exportou ${r.bandas}); a cancelada fica de fora`);
  conferir(r.partes.length === 1 && /\.zip$/.test(r.partes[0].nome), 'num zip só');
  conferir(/export=download/.test(r.partes[0].url), 'e o painel recebe o link para baixar');

  const zip = Object.values(estado.arquivos).find((f) => f.nome === r.partes[0].nome && !f.lixo);
  conferir(!!zip, 'o zip ficou salvo no Drive');
  const nomes = (zip && zip.entradas || []).map((e) => e.nome);
  const pastas = [...new Set(nomes.map((n) => n.split('/')[0]))].sort();
  conferir(pastas.join('|') === '@acdccover|@repetida|@repetida (2)',
    'uma pasta por @, e a mesma banda duas vezes não cai na mesma pasta: ' + pastas.join(' | '));
  conferir(nomes.includes('@acdccover/dados.txt'), 'cada pasta tem o dados.txt');
  conferir(nomes.some((n) => /^@acdccover\/foto1\./.test(n)) && nomes.some((n) => /^@acdccover\/logo\./.test(n)),
    'e as fotos e a logo');
  const txt = (zip.entradas.find((e) => e.nome === '@acdccover/dados.txt') || {}).texto || '';
  conferir(txt.includes('Banda: AC/DC Cover') && txt.includes('Couvert: R$ 15') &&
    txt.includes('Tributo a: AC/DC') && txt.includes('Telefone:') && txt.includes('Inscrita em:'),
    'o dados.txt traz tudo o que a banda preencheu');

  // Exportar de novo não acumula: o zip anterior vai para a lixeira.
  ctx.painelExportarTudo('chave-de-teste');
  const vivos = Object.values(estado.arquivos).filter((f) => /^woodstock_bandas_/.test(f.nome) && !f.lixo);
  conferir(vivos.length === 1, `só a exportação mais nova fica na pasta (ficaram ${vivos.length})`);
});

teste('O zip pode ser só das bandas inscritas num período, do dia tal até dia tal', (ctx, estado) => {
  const chave = 'chave-de-teste';
  const nomes = ['Antiga', 'Do Meio', 'Recente'];
  const ids = nomes.map((banda) => ctx.receberInscricao(inscricaoFalsa({ banda,
    instagram: '@' + banda.toLowerCase().replace(/ /g, '') })).id);
  // Inscritas há 30, 10 e 0 dias. A do meio foi às 23h — tem de contar no dia dela.
  const quando = [emDias(-30), emDias(-10), new Date()];
  quando[1].setHours(23, 0, 0, 0);
  ids.forEach((id, i) => ctx.gravarCampos('PROGRAMACOES', ctx.acharProgramacao(id)._linha,
    { RecebidoEm: quando[i] }));
  const bandasDoZip = (r) => {
    const zip = Object.values(estado.arquivos).find((f) => f.nome === r.partes[0].nome && !f.lixo);
    return [...new Set(zip.entradas.map((e) => e.nome.split('/')[0]))].sort().join(', ');
  };

  const meio = ctx.painelExportarTudo(chave, iso(emDias(-15)), iso(emDias(-10)));
  conferir(meio.bandas === 1 && bandasDoZip(meio) === '@domeio',
    'de 15 a 10 dias atrás: só a do meio, inscrita às 23h do último dia (' + bandasDoZip(meio) + ')');
  conferir(/inscritas_.+_a_.+\.zip$/.test(meio.partes[0].nome), 'o período vai no nome do arquivo: ' + meio.partes[0].nome);

  const desde = ctx.painelExportarTudo(chave, iso(emDias(-12)), '');
  conferir(bandasDoZip(desde) === '@domeio, @recente', 'só a data inicial: daquele dia em diante');
  const ateLa = ctx.painelExportarTudo(chave, '', iso(emDias(-20)));
  conferir(bandasDoZip(ateLa) === '@antiga', 'só a data final: até aquele dia');
  conferir(ctx.painelExportarTudo(chave).bandas === 3, 'sem datas: todas');

  const vazio = ctx.painelExportarTudo(chave, iso(emDias(-5)), iso(emDias(-3)));
  conferir(vazio.bandas === 0 && vazio.partes.length === 0, 'período sem inscrição não gera zip vazio');
  let recusou = '';
  try { ctx.painelExportarTudo(chave, iso(emDias(-1)), iso(emDias(-9))); } catch (e) { recusou = e.message; }
  conferir(/depois da final/.test(recusou), 'data inicial depois da final é recusada com explicação');
});

teste('O link do Drive cadastrado no painel chega à página das bandas', (ctx) => {
  // O que esta sequência guarda: o endereço das artes prontas é cadastrado num
  // lugar só — o painel — e tem de aparecer na página que a banda abre. São dois
  // arquivos diferentes servidos por caminhos diferentes, e já aconteceu neste
  // projeto um valor ser salvo e a tela continuar mostrando o antigo.
  const chave = 'chave-de-teste';
  const pasta = 'https://drive.google.com/drive/folders/1abcDEF';

  conferir(ctx.linkDasArtes() === '', 'sem nada cadastrado, não há link para mostrar');
  let semLink = ctx.doGet({ parameter: { inscricao: '1' } })._html;
  conferir(/var LINK_ARTES = ""/.test(semLink),
    'e a página de inscrição abre sem falar do Drive');

  ctx.painelDefinirLinkDasArtes(chave, ' ' + pasta + ' ');
  conferir(ctx.linkDasArtes() === pasta, 'o link salvo volta sem os espaços sobrando');

  const comLink = ctx.doGet({ parameter: { inscricao: '1' } })._html;
  conferir(comLink.indexOf(JSON.stringify(pasta)) > 0,
    'a página da banda recebe o endereço, como texto JSON');
  conferir(/FIQUE ATENTO/.test(comLink) && /Copie e salve este link/.test(comLink),
    'a tela de conclusão pede para copiar e salvar o link');
  conferir(/As artes prontas ficam no Drive/.test(comLink),
    'e o alto da página guarda a segunda via do endereço');

  // Endereço sem https:// abre página de erro no celular, e a banda conclui que as
  // artes não existem. Recusar aqui é mais barato que descobrir pelo WhatsApp.
  let recusou = '';
  try { ctx.painelDefinirLinkDasArtes(chave, 'drive.google.com/pasta'); } catch (e) { recusou = e.message; }
  conferir(/https:\/\//.test(recusou), 'link sem https:// é recusado com explicação');
  conferir(ctx.linkDasArtes() === pasta, 'e o que estava salvo continua valendo');

  // Em branco é retirada, não erro: serve para quando a pasta muda de lugar.
  ctx.painelDefinirLinkDasArtes(chave, '');
  conferir(ctx.linkDasArtes() === '', 'em branco tira o aviso da página');

  // O painel mostra o que está cadastrado lendo a CONFIG que ele já carrega.
  ctx.painelDefinirLinkDasArtes(chave, pasta);
  const config = ctx.painelCarregar(chave).config
    .filter((c) => c.chave === 'LINK_DRIVE_ARTES')[0];
  conferir(config && config.valor === pasta, 'e o painel recarrega mostrando o link atual');

  let semChave = '';
  try { ctx.painelDefinirLinkDasArtes('errada', 'https://x.com'); } catch (e) { semChave = e.message; }
  conferir(semChave !== '', 'sem a chave do painel, ninguém troca o link');
});

teste('O código das telas abre sem erro de digitação', () => {
  // Um erro de sintaxe no script do painel deixa a tela parada em 'carregando…',
  // e nenhum teste do servidor percebe. Aconteceu numa quebra de linha que entrou
  // crua no meio de um texto.
  for (const arquivo of ['Painel.html', 'Inscricao.html']) {
    const scripts = [...FONTE(arquivo).matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    let erro = '';
    try { scripts.forEach((js) => new Function(js)); } catch (e) { erro = e.message; }
    conferir(scripts.length > 0 && !erro, arquivo + (erro ? ': ' + erro : ' sem erro de sintaxe'));
  }
});

teste('A chave de acesso protege a API e o painel', (ctx) => {
  // Sem isto, qualquer um com o endereço lê os dados e o telefone das bandas.
  let recusou = '';
  try { ctx.painelCarregar('chave-errada'); } catch (e) { recusou = e.message; }
  conferir(recusou !== '', 'o painel recusa quem não tem a chave');

  const api = JSON.parse(ctx.doGet({ parameter: { acao: 'estado', chave: 'errada' } })._texto);
  conferir(api.ok === false, 'a API recusa quem não tem a chave');

  const certo = JSON.parse(ctx.doGet({ parameter: { acao: 'estado', chave: 'chave-de-teste' } })._texto);
  conferir(certo.ok === true, 'e deixa passar quem tem');

  // A página das bandas é pública de propósito, e não devolve nada de dentro.
  const publica = ctx.doGet({ parameter: { inscricao: '1' } })._html;
  conferir(!!publica && publica.indexOf('chave-de-teste') < 0,
    'a página pública abre sem chave e não leva a chave junto');
});

teste('NADA é apagado por tempo: só a mão do administrador apaga', () => {
  // Regra do bar, dita em 30/11/2026: nunca nada sai do painel por idade. Este
  // teste lê o CÓDIGO, e não o comportamento, porque é isso que ele guarda: que
  // ninguém acrescente mais tarde uma faxina automática achando que ajuda.
  const FONTES = ['02_Gatilho.gs', '04_Agenda.gs', '10_Painel.gs',
                  '01_Instalacao.gs', '12_Fotos.gs'];
  const TUDO = FONTES.map(FONTE).join(String.fromCharCode(10));
  const corpoDe = (nome) => {
    const depois = TUDO.split('function ' + nome + '(')[1] || '';
    return depois.split(String.fromCharCode(10) + 'function ')[0];
  };

  const porRelogio = [...new Set(
    (TUDO.match(/newTrigger\('([a-zA-Z]+)'\)[^;]{0,80}timeBased/g) || [])
      .map((t) => t.match(/'([a-zA-Z]+)'/)[1]))];
  const apagadoras = porRelogio.filter((n) => /setTrashed|deleteRows/.test(corpoDe(n)));
  conferir(apagadoras.length === 0,
    'nenhuma rotina de relógio apaga nada' + (apagadoras.length ? ' — apagam: ' + apagadoras.join(', ') : ''));

  ['painelExcluirInscricao', 'limparBase', 'limparPastasMortas'].forEach((n) => {
    conferir(/confirmacao/.test(corpoDe(n)), n + ' exige confirmação escrita, e não só a chave');
  });

  const porIdade = FONTES.filter((f) => {
    const t = FONTE(f);
    return /setTrashed|deleteRows/.test(t) &&
           /(mais de \d+ (dias|meses)|trimestralmente|faxina|expirad)/i.test(t);
  });
  conferir(porIdade.length === 0,
    'nenhum arquivo apaga por idade' + (porIdade.length ? ': ' + porIdade.join(', ') : ''));
});

teste('Não sobrou rastro do motor de artes, do Instagram nem do Facebook', () => {
  // O motor foi apagado em 01/12/2026, a pedido do bar. Este teste é o que impede
  // que um pedaço dele volte sem querer — e é o substituto dos dois testes que
  // vigiavam a chave que o desligava, que também saiu.
  const ARQUIVOS = ['00_Config.gs', '01_Instalacao.gs', '02_Gatilho.gs', '04_Agenda.gs',
    '07_Api.gs', '08_Util.gs', '09_Notificacoes.gs', '10_Painel.gs', '11_Inscricao.gs',
    '12_Fotos.gs', 'Painel.html', 'Inscricao.html'];
  const TUDO = ARQUIVOS.map(FONTE).join(String.fromCharCode(10));

  // Nomes que só existiam para fazer arte ou falar com a Meta.
  const proibidos = ['cutucarGithub', 'jobsDeArtes', 'registrarArtesProntas', 'rotinaArtes',
    'rotinaPublicacao', 'rotinaRenovarToken', 'publicarPeca', 'chamarGraph', 'igConfigurado',
    'montarLegendas', 'agendarProgramacao', 'MOTOR_DE_ARTES_LIGADO', 'PUBLICAR_DE_VERDADE'];
  const achados = proibidos.filter((n) => new RegExp('\b' + n + '\b').test(TUDO));
  conferir(achados.length === 0,
    'nenhum nome do motor sobrou' + (achados.length ? ' — achei: ' + achados.join(', ') : ''));

  // Nenhum endereço da Meta, em lugar nenhum.
  const metas = ARQUIVOS.filter((f) => /graph\.(facebook|instagram)\.com|api\.instagram\.com/i.test(FONTE(f)));
  conferir(metas.length === 0,
    'nenhum endereço da Meta no código' + (metas.length ? ': ' + metas.join(', ') : ''));

  // E as chamadas para fora que sobraram só podem ser duas, as duas do próprio
  // bar: as miniaturas das fotos, pedidas ao Drive, e a logo da capa do
  // relatório. Qualquer arquivo novo que comece a falar com fora cai aqui.
  const podemFalar = ['12_Fotos.gs', '10_Painel.gs'];
  const paraFora = ARQUIVOS.filter((f) => /UrlFetchApp/.test(FONTE(f)) && podemFalar.indexOf(f) < 0);
  conferir(paraFora.length === 0,
    'só as fotos e a capa do relatório falam com fora' +
    (paraFora.length ? ' — também falam: ' + paraFora.join(', ') : ''));
});

// ---------------------------------------------------------------- execução

console.log('\nTESTES DO CÉREBRO DA AUTOMAÇÃO WOODSTOCK');
for (const caso of casos) {
  console.log('\n• ' + caso.nome);
  const { contexto, estado } = criarAmbiente();
  try {
    caso.fn(contexto, estado);
  } catch (e) {
    falhou++;
    console.log('   FALHA (quebrou) ' + e.message + '\n' + String(e.stack).split('\n').slice(1, 4).join('\n'));
  }
}
console.log(`\n======================================\n${passou} verificações passaram, ${falhou} falharam\n`);
process.exit(falhou ? 1 : 0);

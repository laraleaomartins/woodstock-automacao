/**
 * O que acontece quando uma banda envia o formulário.
 * Este gatilho roda nos servidores do Google, com o computador desligado.
 */

function aoReceberResposta(e) {
  try {
    return comTrava('aoReceberResposta', function () { return processarResposta(e.response); });
  } catch (erro) {
    registrar('ERRO', '', 'RESPOSTA_FALHOU', erro.message + ' | ' + erro.stack);
    avisarFalhaInterna('Não consegui processar uma resposta do formulário', erro.message);
    throw erro;
  }
}

function processarResposta(resposta) {
  var d = extrairCampos(resposta);
  d.arquivos = (d.fotos || []).map(blobDoDrive).filter(Boolean);
  d.logoArquivo = d.logo.length ? blobDoDrive(d.logo[0]) : null;
  return criarProgramacao(d, resposta.getId(), 'formulário Google');
}

function blobDoDrive(fileId) {
  try {
    var arq = DriveApp.getFileById(fileId);
    return arq.getBlob().setName(arq.getName());
  } catch (e) {
    registrar('ERRO', '', 'LEITURA_ARQUIVO', 'Não consegui ler ' + fileId + ': ' + e.message);
    return null;
  }
}

/**
 * Cria a programação a partir dos dados já normalizados. É por aqui que entram
 * tanto o formulário do Google quanto a página de inscrição própria.
 */
function criarProgramacao(d, origemId, origem) {
  // Proteção contra duplicidade: a mesma inscrição nunca vira duas programações.
  var jaExiste = linhas(ABA.PROGRAMACOES).filter(function (p) {
    return String(p.RespostaId) === String(origemId);
  });
  if (jaExiste.length) {
    registrar('AVISO', jaExiste[0].ID, 'INSCRICAO_DUPLICADA',
      'Inscrição ' + origemId + ' já processada.');
    return jaExiste[0].ID;
  }

  var problemas = validar(d);
  if (problemas.length) {
    registrar('ERRO', '', 'INSCRICAO_INVALIDA', problemas.join('; ') + ' | banda=' + d.banda);
    avisarFalhaInterna('Inscrição com problema (' + (origem || '') + ')',
      'Banda: ' + d.banda + '\nProblemas:\n- ' + problemas.join('\n- ') +
      '\n\nNada foi criado. Peça o reenvio à banda.');
    return null;
  }

  var id = slugDe(d.dataShow, d.banda);
  id = idUnico(id);

  var pasta = criarPastasDaProgramacao(id);
  var recebidos = subpasta(pasta, 'RECEBIDOS');
  var arquivos = guardarArquivos(recebidos, d);

  var modo = cfg('MODO_OPERACAO');
  aba(ABA.PROGRAMACOES).appendRow([
    id, new Date(), d.banda, d.telefone, d.instagram,
    fmt(d.dataShow, 'yyyy-MM-dd'), pad2(d.hora.h) + ':' + pad2(d.hora.min),
    DIAS_SEMANA[d.dataShow.getDay()], pasta.getId(), SIT.AGUARDANDO_ARTES, modo,
    JSON.stringify({ recebidos: arquivos }), '', '', '', origemId, new Date()
  ]);

  // Avisa a oficina na hora, em vez de esperar o ciclo dela.
  cutucarGithub();

  registrar('INFO', id, 'PROGRAMACAO_CRIADA',
    d.banda + ' em ' + fmt(d.dataShow, 'dd/MM/yyyy') + ' | ' + arquivos.fotos.length +
    ' foto(s), logo=' + (arquivos.logo ? 'sim' : 'nao') + ' | modo=' + modo);

  notificar('Nova banda inscrita: ' + d.banda,
    'Entrou uma inscrição nova na programação.\n\n' +
    'Banda: ' + d.banda + '\n' +
    'Show: ' + fmt(d.dataShow, 'dd/MM/yyyy') + ' (' + DIAS_SEMANA[d.dataShow.getDay()] + ') às ' +
    pad2(d.hora.h) + 'h' + pad2(d.hora.min) + '\n' +
    'Instagram: ' + d.instagram + '\n' +
    'Contato: ' + d.telefone + '\n' +
    'Fotos recebidas: ' + arquivos.fotos.length + (arquivos.logo ? ' + logo' : ' (sem logo)') + '\n\n' +
    'As artes entram na fila de produção e saem em até 15 minutos.\n' +
    'Modo atual: ' + (modo === 'AUTOMATICO' ? 'AUTOMÁTICO (publica sozinho)' :
      'COM APROVAÇÃO (vai esperar você aprovar no painel)') + '\n\n' + linkPainel(),
    id);

  return id;
}

/** Lê a resposta pelo título da pergunta, sem depender da ordem. */
function extrairCampos(resposta) {
  var mapa = {};
  resposta.getItemResponses().forEach(function (ir) {
    mapa[ir.getItem().getTitle()] = ir.getResponse();
  });
  var pega = function (pedaco) {
    var chave = Object.keys(mapa).filter(function (t) {
      return t.toLowerCase().indexOf(pedaco) >= 0;
    })[0];
    return chave ? mapa[chave] : '';
  };
  var brutaData = pega('data do show');
  var brutaHora = pega('horário do show') || pega('horario do show');
  return {
    banda: String(pega('nome da banda')).trim(),
    telefone: String(pega('telefone')).trim(),
    instagram: arrobaLimpa(pega('instagram')),
    dataShowBruta: brutaData,
    dataShow: brutaData ? paraData(brutaData) : null,
    hora: paraHora(brutaHora),
    fotos: [].concat(pega('fotos da banda') || []),
    logo: [].concat(pega('logotipo') || []),
    email: resposta.getRespondentEmail()
  };
}

function validar(d) {
  var problemas = [];
  if (!d.banda) problemas.push('Nome da banda em branco.');
  if (!d.dataShow || isNaN(d.dataShow.getTime())) problemas.push('Data do show inválida.');
  if (d.dataShow && !isNaN(d.dataShow.getTime())) {
    var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    if (d.dataShow.getTime() < hoje.getTime()) problemas.push('Data do show já passou.');
  }
  if (!(d.arquivos || []).length) problemas.push('Nenhuma foto enviada.');
  if (!d.instagram) problemas.push('@ do Instagram em branco.');
  if (String(d.telefone).replace(/\D/g, '').length < 10) problemas.push('Telefone incompleto.');

  // Tudo obrigatório, menos a logo e os campos que dependem de uma marcação.
  //
  // O horário: a hora que a banda sobe ao palco é o que o público procura. Em
  // branco, a divulgação sai sem ela ou com um horário suposto por alguém.
  if (!d.hora) problemas.push('Horário do show em branco.');

  // O couvert é exigido na TELA DE INSCRIÇÃO, e só nela. Antes era opcional e o
  // branco queria dizer entrada franca; agora é resposta exigida, porque branco
  // também é o que acontece quando a pessoa não viu o campo, e as duas coisas eram
  // indistinguíveis.
  //
  // Por que só na tela: o formulário antigo do Google nunca teve campo de couvert.
  // Exigir lá faria toda resposta vinda dele ser recusada — uma porta que
  // funcionava passaria a recusar tudo, sem ninguém ter pedido isso.
  if (d.daPagina && !d.couvert) problemas.push('Valor do couvert em branco.');

  // Os condicionais: isentos enquanto a caixa não é marcada, exigidos depois dela.
  // Marcar "é tributo" e não dizer a quem deixa a informação pela metade, que é
  // pior do que não ter marcado.
  if (d.pediuTributo && !d.tributo) {
    problemas.push('Você marcou que o show é tributo, mas não disse a qual banda.');
  }
  if (d.pediuColab && !(d.colabs || []).length) {
    problemas.push('Você marcou a colaboração, mas não informou o perfil.');
  }

  return problemas;
}

/** Se duas bandas tocam no mesmo dia, o segundo vira ..._2. */
function idUnico(base) {
  var usados = linhas(ABA.PROGRAMACOES).map(function (p) { return String(p.ID); });
  if (usados.indexOf(base) < 0) return base;
  for (var n = 2; n < 50; n++) {
    if (usados.indexOf(base + '_' + n) < 0) return base + '_' + n;
  }
  return base + '_' + Date.now();
}

function criarPastasDaProgramacao(id) {
  var pasta = subpasta(subpasta(pastaRaiz(), 'PROGRAMACOES'), id);

  // Só RECEBIDOS. As outras quatro — ARTES-FEED, ARTES-STORIES, LEGENDAS e
  // AGENDAMENTOS — eram preenchidas pelo motor de artes e pela publicação, e os
  // dois estão desligados. Continuavam nascendo a cada inscrição e ficavam vazias
  // para sempre: em 30/11/2026 foram 48 subpastas de 12 shows para a lixeira, e
  // sem esta mudança elas voltariam na próxima banda que se inscrevesse.
  //
  // Se o motor for religado, o próprio código que escreve nelas as cria na hora
  // (subpasta cria quando não existe), então religar não exige mexer aqui.
  if (MOTOR_DE_ARTES_LIGADO) {
    ['ARTES-FEED', 'ARTES-STORIES', 'LEGENDAS', 'AGENDAMENTOS'].forEach(function (n) {
      subpasta(pasta, n);
    });
  }
  subpasta(pasta, 'RECEBIDOS');
  return pasta;
}

/**
 * Guarda os arquivos recebidos na pasta da programação. Serve tanto para o que
 * chega do formulário do Google quanto da página de inscrição própria — os dois
 * caminhos entregam os arquivos já como blobs.
 */
function guardarArquivos(destino, d) {
  var saida = { fotos: [], logo: null };
  (d.arquivos || []).forEach(function (blob, i) {
    var guardado = gravarArquivo(destino, blob, 'foto' + (i + 1));
    if (guardado) saida.fotos.push(guardado);
  });
  if (d.logoArquivo) saida.logo = gravarArquivo(destino, d.logoArquivo, 'logo');
  // Quem se inscreveu disse se são integrantes separados para juntar numa foto só.
  saida.juntar = d.juntar === true;
  // O couvert entra na arte; os perfis da colaboração, na hora de publicar. Os dois
  // ficam aqui dentro de propósito: este pedaço é o único que o sistema carrega
  // adiante quando as artes ficam prontas, e os colaboradores só são usados depois
  // disso. Guardados em qualquer outro lugar, se perderiam no meio do caminho.
  saida.couvert = String(d.couvert == null ? '' : d.couvert);
  // Tributo entra aqui pelo mesmo motivo do couvert: este pedaço é o único que o
  // sistema carrega adiante, e guardado em outro lugar se perderia no caminho.
  saida.tributo = String(d.tributo == null ? '' : d.tributo);
  saida.colabs = [].concat(d.colabs || []).slice(0, 3);
  return saida;
}

function gravarArquivo(destino, blob, prefixo) {
  try {
    var ext = (String(blob.getName() || '').match(/\.[A-Za-z0-9]+$/) || ['.jpg'])[0];
    var arq = destino.createFile(blob.setName(prefixo + ext));
    return { id: arq.getId(), nome: arq.getName(), tipo: arq.getMimeType() };
  } catch (e) {
    registrar('ERRO', '', 'GRAVACAO_ARQUIVO', 'Não consegui guardar ' + prefixo + ': ' + e.message);
    return null;
  }
}

function pad2(n) { return (n < 10 ? '0' : '') + n; }

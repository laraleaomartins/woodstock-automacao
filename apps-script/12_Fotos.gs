/**
 * As fotos de uma programação, vistas e trocadas pelo painel.
 *
 * O problema que isto resolve: o tratamento automático acerta na maioria das
 * fotos, mas não em todas. Quando erra numa, até aqui não havia saída — a
 * programação inteira ficava com o resultado ruim, ou a banda tinha de preencher o
 * formulário de novo. Agora dá para baixar a foto original, arrumar fora do
 * sistema e devolver a versão corrigida, sem incomodar quem se inscreveu.
 *
 * Três versões convivem, e NUNCA uma apaga a outra:
 *   - a ORIGINAL que a banda enviou, que fica intocada e sempre disponível;
 *   - o resultado do tratamento automático, que é refeito a cada produção;
 *   - a EDITADA à mão, quando existir.
 *
 * A regra de prioridade é uma só, e vale em toda produção: havendo editada, é ela
 * que vai para a arte. Produzir de novo não desfaz uma edição manual — seria
 * jogar fora o trabalho de quem editou, justamente no momento em que o sistema
 * está tentando de novo porque errou antes.
 */

function recebidosDe(prog) {
  try {
    return JSON.parse(prog.Artes || '{}').recebidos || {};
  } catch (x) {
    return {};
  }
}

function gravarRecebidos(prog, recebidos) {
  var artes = {};
  try { artes = JSON.parse(prog.Artes || '{}'); } catch (x) { artes = {}; }
  artes.recebidos = recebidos;
  gravarCampos(ABA.PROGRAMACOES, prog._linha, { Artes: JSON.stringify(artes) });
}

/**
 * As fotos de uma programação, do jeito que o painel precisa mostrar.
 *
 * Cada foto vem com o que se sabe dela: o nome do arquivo, qual versão está
 * valendo, o que o tratamento automático achou dela e, quando houve problema, o
 * motivo em português.
 *
 * O estado distingue o que a MÁQUINA mediu do que a PESSOA viu. O sistema sabe
 * dizer que não conseguiu separar alguém do fundo; não sabe dizer que a arte ficou
 * feia. Misturar as duas coisas faria o painel afirmar uma capacidade que não
 * existe.
 */
/**
 * O endereço da pasta onde as FOTOS da banda estão de verdade.
 *
 * O botão do painel abria a pasta do show, que é só um invólucro: dentro dela está
 * a RECEBIDOS, e é lá que as fotos ficam. Era um clique a mais toda vez — e virou
 * um clique a mais e nada mais, depois que as outras quatro subpastas foram
 * apagadas e sobrou só ela dentro.
 *
 * O identificador da RECEBIDOS é guardado na primeira vez que é procurado. Procurar
 * no Drive custa uma viagem, e o painel lista uma dúzia de bandas de uma vez:
 * fazendo isso a cada carregamento, seriam doze viagens só para montar links.
 *
 * Sem RECEBIDOS — inscrição antiga, pasta mexida à mão — cai na pasta do show, que
 * é onde a pessoa consegue se virar. Link que não abre é pior que link que abre um
 * nível acima.
 */
function pastaDasFotos(prog) {
  if (!prog || !prog.PastaId) return '';

  var recebidos = recebidosDe(prog);
  if (recebidos.pastaFotosId) return String(recebidos.pastaFotosId);

  try {
    var achadas = DriveApp.getFolderById(prog.PastaId).getFoldersByName('RECEBIDOS');
    if (!achadas.hasNext()) return String(prog.PastaId);
    var id = achadas.next().getId();
    recebidos.pastaFotosId = id;
    gravarRecebidos(prog, recebidos);
    return id;
  } catch (e) {
    return String(prog.PastaId);
  }
}

function fotosDaProgramacao(prog) {
  var recebidos = recebidosDe(prog);
  return (recebidos.fotos || []).map(function (f, i) {
    var manual = f.manual || null;
    return {
      indice: i,
      nome: String(f.nome || ('foto' + (i + 1))),
      idOriginal: String(f.id || ''),
      previaOriginal: f.id ? 'https://drive.google.com/thumbnail?id=' + f.id + '&sz=w400' : '',
      editada: manual ? {
        nome: String(manual.nome || ''),
        quando: manual.quando ? fmt(new Date(manual.quando), 'dd/MM/yyyy HH:mm') : '',
        previa: 'https://drive.google.com/thumbnail?id=' + manual.id + '&sz=w400'
      } : null,
      usando: manual ? 'editada' : 'original',
      estado: String(f.estado || 'sem_informacao'),
      motivo: String(f.motivo || '')
    };
  });
}

// ---------------------------------------------------------------- painel

/**
 * TODAS as prévias de uma programação, numa viagem só.
 *
 * Por que isto existe, e é a correção de um erro meu: a primeira versão buscava uma
 * foto por vez, achando que era mais gentil do que pedir tudo de uma vez. Cada ida e
 * volta ao Apps Script custa de 2 a 3 segundos, então quatro fotos de uma banda
 * viravam mais de dez segundos de quadrado cinza na tela. Trocar o quadrado de
 * imagem quebrada por um quadrado cinza que demora não é conserto.
 *
 * Agora é uma viagem por banda, e o painel pede as de todas as bandas ao mesmo
 * tempo. O tempo total passa a ser o de UMA ida e volta, não o de quatro vezes o
 * número de bandas.
 *
 * O que cabe numa resposta: a miniatura que o Drive já guarda tem uns poucos
 * quilobytes, então quatro delas somam bem menos que as artes que o painel já
 * carrega hoje.
 */
function painelPreviasDaProgramacao(chave, id) {
  exigirChave(chave);
  var prog = acharProgramacao(id);
  if (!prog) throw new Error('Programação não encontrada.');

  var previa = function (indice, idArquivo) {
    var saida = { indice: indice, dados: '', erro: '' };
    if (!idArquivo) {
      saida.erro = 'sem arquivo';
      return saida;
    }
    try {
      saida.dados = previaDeArquivo(idArquivo);
      if (!saida.dados) saida.erro = 'não consegui montar a prévia';
    } catch (e) {
      saida.erro = 'não consegui abrir o arquivo';
    }
    return saida;
  };

  var lista = (recebidosDe(prog).fotos || []).map(function (foto, i) {
    var usar = foto.manual && foto.manual.id ? foto.manual : foto;
    return previa(i, usar && usar.id);
  });

  // O logo vai na mesma viagem, com o índice que o marca como fora da lista.
  var logo = logoDaProgramacao(prog);
  if (logo) lista.push(previa(INDICE_DO_LOGO, logo.id));
  return lista;
}

/**
 * A imagem pequena de um arquivo do Drive, pronta para entrar numa página.
 *
 * Quem busca é o sistema, e não o navegador. O caminho do navegador não funciona:
 * o endereço público do Drive só responde a quem está com a sessão do Google, as
 * fotos das bandas são particulares, e o painel roda dentro de uma moldura isolada
 * para onde o navegador não manda essa sessão. Medido: o endereço devolve 302, e a
 * tela ficava com o quadrado de imagem quebrada.
 */
function previaDeArquivo(idArquivo, lado) {
  lado = lado || 400;

  // CAMINHO BOM: pedir ao Drive a miniatura NO TAMANHO QUE SE QUER.
  //
  // O getThumbnail() do Apps Script não deixa escolher tamanho, e o que ele devolve
  // não é pequeno: medido num relatório de 17 bandas, vieram imagens de 1600x800 e
  // 1446x1088, e o PDF fechou em 15,7 MB. Isso não é miniatura, é a foto.
  //
  // O endereço de miniatura do Drive aceita um sufixo de tamanho (=s400). Ele não é
  // público — só responde a quem está autenticado —, e aqui quem pede é o próprio
  // script, com o token dele. Nenhuma permissão nova: o acesso ao Drive e o de fazer
  // chamadas externas já são usados pelo resto do sistema.
  try {
    var ficha = UrlFetchApp.fetch(
      'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(idArquivo) +
      '?fields=thumbnailLink&supportsAllDrives=true',
      { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
        muteHttpExceptions: true });
    if (ficha.getResponseCode() === 200) {
      var link = JSON.parse(ficha.getContentText()).thumbnailLink;
      if (link) {
        link = link.replace(/=s\d+(-c)?$/, '') + '=s' + lado;
        var r = UrlFetchApp.fetch(link, {
          headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
          muteHttpExceptions: true });
        if (r.getResponseCode() === 200) {
          var b = r.getBlob();
          return 'data:' + (b.getContentType() || 'image/jpeg') + ';base64,' +
            Utilities.base64Encode(b.getBytes());
        }
      }
    }
  } catch (e) { /* cai para o caminho de baixo */ }

  // CAMINHO DE RESERVA: a miniatura que o Apps Script dá, sem escolher tamanho.
  // Pesa mais, mas é melhor que a foto não aparecer.
  var arquivo = DriveApp.getFileById(idArquivo);
  var blob = null;
  try { blob = arquivo.getThumbnail(); } catch (e2) { blob = null; }
  if (!blob) {
    var tamanho = 0;
    try { tamanho = arquivo.getSize(); } catch (e3) { tamanho = 0; }
    if (!tamanho || tamanho > 900 * 1024) return '';
    blob = arquivo.getBlob();
  }
  return 'data:' + (blob.getContentType() || 'image/jpeg') + ';base64,' +
    Utilities.base64Encode(blob.getBytes());
}

/**
 * O logo que a banda mandou, se mandou.
 *
 * Ele é guardado FORA da lista de fotos, num campo próprio — por isso o painel
 * nunca o mostrava e ele não entrava no "baixar todas". Para quem faz a arte, o
 * logo é tão necessário quanto as fotos: é ele que leva o nome da banda desenhado.
 *
 * O índice -1 o identifica nas funções que trabalham por índice. Não é número de
 * posição na lista: é a marca de "este não está na lista".
 */
var INDICE_DO_LOGO = -1;

function logoDaProgramacao(prog) {
  var logo = recebidosDe(prog).logo;
  if (!logo || !logo.id) return null;
  return { id: String(logo.id), nome: String(logo.nome || 'logo') };
}

function painelFotos(chave, id) {
  exigirChave(chave);
  var prog = acharProgramacao(id);
  if (!prog) throw new Error('Programação não encontrada.');
  return fotosDaProgramacao(prog);
}

/**
 * Baixa uma foto no tamanho em que ela chegou.
 *
 * A original, e não a miniatura: o objetivo é justamente poder editá-la fora do
 * sistema, e uma imagem reduzida não serve para isso.
 */
function painelBaixarFoto(chave, id, indice, qual) {
  exigirChave(chave);
  var prog = acharProgramacao(id);
  if (!prog) throw new Error('Programação não encontrada.');

  var alvo;
  if (qual === 'logo' || Number(indice) === INDICE_DO_LOGO) {
    alvo = logoDaProgramacao(prog);
    if (!alvo) throw new Error('Esta banda não mandou logo.');
  } else {
    var foto = (recebidosDe(prog).fotos || [])[Number(indice)];
    if (!foto) throw new Error('Foto não encontrada nesta programação.');
    alvo = (qual === 'editada' && foto.manual) ? foto.manual : foto;
  }
  var arq = DriveApp.getFileById(alvo.id);
  var blob = arq.getBlob();
  return {
    nome: arq.getName(),
    tipo: blob.getContentType(),
    conteudo: Utilities.base64Encode(blob.getBytes())
  };
}

/** Junta num .zip as fotos como estão valendo hoje, para baixar de uma vez. */
function painelBaixarFotosTodas(chave, id) {
  exigirChave(chave);
  var prog = acharProgramacao(id);
  if (!prog) throw new Error('Programação não encontrada.');

  var arquivos = [];
  var falhas = [];
  (recebidosDe(prog).fotos || []).forEach(function (foto, i) {
    [['original', foto], ['editada', foto.manual]].forEach(function (par) {
      if (!par[1] || !par[1].id) return;
      try {
        var arq = DriveApp.getFileById(par[1].id);
        var ext = (String(arq.getName()).match(/\.[A-Za-z0-9]+$/) || ['.jpg'])[0];
        arquivos.push(arq.getBlob().setName(
          'foto' + (i + 1) + '_' + par[0] + ext));
      } catch (e) {
        falhas.push('foto' + (i + 1) + ' (' + par[0] + ')');
      }
    });
  });
  // O logo vai junto. Quem baixa tudo vai fazer a arte, e sem o logo falta
  // justamente a peça que leva o nome da banda desenhado.
  var logo = logoDaProgramacao(prog);
  if (logo) {
    try {
      var arqLogo = DriveApp.getFileById(logo.id);
      var extLogo = (String(arqLogo.getName()).match(/\.[A-Za-z0-9]+$/) || ['.png'])[0];
      arquivos.push(arqLogo.getBlob().setName('logo' + extLogo));
    } catch (e) {
      falhas.push('logo');
    }
  }

  if (!arquivos.length) throw new Error('Não consegui baixar nenhum arquivo.');

  var zip = Utilities.zip(arquivos, id + '_fotos.zip');
  return {
    nome: zip.getName(), tipo: 'application/zip',
    conteudo: Utilities.base64Encode(zip.getBytes()),
    quantas: arquivos.length, falhas: falhas
  };
}

// Limites do que o painel aceita receber. Imagem muito pequena não tem como
// render arte de 1080 pixels sem ficar borrada, e arquivo grande demais não cabe
// no que o Apps Script consegue manipular de uma vez.
var LADO_MINIMO_EDITADA = 600;
var BYTES_MAXIMO_EDITADA = 15 * 1024 * 1024;


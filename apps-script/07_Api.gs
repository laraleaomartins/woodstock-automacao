/**
 * Porta de entrada do sistema pela web.
 *
 * Serve três coisas no mesmo endereço:
 *  - a página pública de inscrição das bandas (sem chave: é para qualquer um);
 *  - o painel administrativo (quando você abre no navegador com a chave);
 *  - as ações do painel, para quem tem a chave.
 *
 * Fora a inscrição, tudo é protegido por uma chave secreta.
 */

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.inscricao) return paginaDeInscricao();   // página pública das bandas

  // Os ajustes que a página de inscrição mostra, para quem a serve de fora do
  // Google. NÃO pede chave de propósito: tudo aqui já aparece na própria página
  // que qualquer um abre — o perfil do bar, o endereço da pasta das artes e as
  // orientações de foto. Nada daqui toca em dado de banda.
  if (p.acao === 'pagina') {
    return json({ ok: true, perfil: cfg('PERFIL_OFICIAL'), linkArtes: linkDasArtes(),
      couvert: valorDeCouvert(cfg('COUVERT_FIXO')),
      ladoMaximo: LADO_MAXIMO_FOTO, informativo: TEXTO_INFORMATIVO });
  }

  if (!p.acao) return paginaDoPainel(p.chave);

  if (!chaveValida(p.chave)) return json({ ok: false, erro: 'chave inválida' });

  try {
    switch (p.acao) {
      case 'ping':       return json({ ok: true, quando: new Date().toISOString() });
      case 'estado':     return json({ ok: true, estado: estadoDoSistema() });
      case 'link_artes': return json({ ok: true, link: linkDasArtes() });
      default:           return json({ ok: false, erro: 'ação desconhecida: ' + p.acao });
    }
  } catch (erro) {
    registrar('ERRO', '', 'API_GET', p.acao + ': ' + erro.message);
    return json({ ok: false, erro: limparSegredos(erro.message) });
  }
}

function doPost(e) {
  var corpo = {};
  try { corpo = JSON.parse(e.postData.contents); } catch (x) { corpo = {}; }

  // A inscrição não pede chave: é a mesma porta que a página pública das bandas já
  // usa. Ela se protege sozinha, com validação, campo-isca e freio por hora.
  if (corpo.acao === 'inscricao') {
    try {
      return json(receberInscricao(corpo.dados || {}));
    } catch (erro) {
      registrar('ERRO', '', 'INSCRICAO_API', erro.message);
      return json({ ok: false, problemas: ['Não consegui registrar. Tente de novo.'] });
    }
  }

  if (!chaveValida(corpo.chave)) return json({ ok: false, erro: 'chave inválida' });

  try {
    switch (corpo.acao) {
      case 'relatorio':
        // O mesmo relatório do painel, pela API. Serve para conferir o arquivo sem
        // depender do navegador, e para quem quiser automatizar o envio dele.
        return json({ ok: true, resultado: painelRelatorio(corpo.chave, corpo.periodo,
          corpo.de, corpo.ate, corpo.concluidas) });
      case 'limpar_pastas_mortas':
        // Sem a palavra exata, só CONTA o que apagaria. Ver limparPastasMortas.
        return json({ ok: true, resultado:
          limparPastasMortas(corpo.chave, corpo.confirmacao) });
      case 'limpar_base':
        // Apaga TODOS os dados das bandas. Pede a palavra exata além da chave —
        // ver limparBase, em 10_Painel.gs.
        return json({ ok: true, resultado:
          limparBase(corpo.chave, corpo.confirmacao) });
      case 'marcar_concluida':
        // O mesmo sim-ou-não da caixa do painel. `feito` true marca, false desmarca.
        return json({ ok: true, resultado:
          painelMarcarConcluida(corpo.chave, corpo.id, corpo.feito) });
      case 'excluir_inscricao':
        // A MESMA exclusão do botão do painel, com as MESMAS duas proteções: a
        // chave e a palavra EXCLUIR escrita por inteiro. Não é um caminho mais
        // fácil de apagar — é o mesmo caminho, por outra porta.
        //
        // Existe porque a janelinha que pede a palavra não aparece em navegador
        // automatizado, e tirar uma inscrição de teste passou a depender de
        // alguém estar na frente da tela para dar um clique.
        return json({ ok: true, resultado:
          painelExcluirInscricao(corpo.chave, corpo.id, corpo.confirmacao) });
      case 'cancelar_programacao':
        // Cancela a programação inteira. Existe para limpar inscrição de teste sem
        // precisar abrir o painel.
        return json({ ok: true, resultado: cancelarProgramacao(corpo.id) });
      case 'baixar_foto':
        return json({ ok: true, arquivo:
          painelBaixarFoto(corpo.chave, corpo.id, corpo.indice, corpo.qual) });
      case 'fotos':
        return json({ ok: true, fotos: painelFotos(corpo.chave, corpo.id) });
      case 'definir_config':
        return json({ ok: true, resultado: definirCfg(corpo.nome, corpo.valor) });
      case 'definir_link_artes':
        // O link da pasta do Drive que a página de inscrição mostra às bandas.
        return json({ ok: true, resultado:
          painelDefinirLinkDasArtes(corpo.chave, corpo.link) });
      case 'listar_programacoes':
        return json({ ok: true, programacoes: linhas(ABA.PROGRAMACOES).map(function (p) {
          // Couvert, tributo e colaboração moram dentro do registro dos arquivos
          // recebidos, e não em colunas. A listagem os trazia de fora, e por isso
          // mostrava uma inscrição sem justamente o que a banda preencheu — num
          // painel de coleta, a API tem de entregar o que foi coletado.
          var r = recebidosDe(p);
          return { id: p.ID, banda: p.Banda, telefone: String(p.Telefone || ''),
            instagram: String(p.InstagramBanda || ''),
            recebido: String(p.RecebidoEm), data: String(p.DataShow),
            hora: horaTexto(p.HoraShow), diaSemana: String(p.DiaSemana || ''),
            situacao: p.Situacao, modo: p.Modo,
            concluida: concluidaSim(p.Concluida),
            couvert: String(r.couvert || ''),
            tributo: String(r.tributo || ''),
            colabs: [].concat(r.colabs || []),
            fotos: (r.fotos || []).length, temLogo: !!r.logo,
            erro: String(p.Erro || ''), avisos: String(p.Avisos || ''), origem: String(p.RespostaId || '') };
        }) });
      case 'listar_logs':
        return json({ ok: true, logs: linhas(ABA.LOGS).slice(-Number(corpo.quantos || 25)).map(function (l) {
          return { quando: String(l.Quando), nivel: l.Nivel, prog: l.Programacao,
            evento: l.Evento, detalhe: String(l.Detalhe || '').slice(0, 300) };
        }) });
      default:
        return json({ ok: false, erro: 'ação desconhecida: ' + corpo.acao });
    }
  } catch (erro) {
    registrar('ERRO', corpo.id || '', 'API_POST', corpo.acao + ': ' + erro.message);
    return json({ ok: false, erro: limparSegredos(erro.message) });
  }
}

function chaveValida(chave) {
  var esperada = segredo('API_TOKEN');
  if (!esperada) return false;
  var recebida = String(chave || '');
  if (recebida.length !== esperada.length) return false;
  var diff = 0;
  for (var i = 0; i < esperada.length; i++) {
    diff |= esperada.charCodeAt(i) ^ recebida.charCodeAt(i);
  }
  return diff === 0;
}




function estadoDoSistema() {
  var progs = linhas(ABA.PROGRAMACOES);
  var ags = linhas(ABA.AGENDAMENTOS);
  var contar = function (lista, campo) {
    var c = {};
    lista.forEach(function (x) { c[x[campo]] = (c[x[campo]] || 0) + 1; });
    return c;
  };
  return {
    programacoes: progs.length,
    porSituacao: contar(progs, 'Situacao'),
    agendamentos: ags.length,
    postsPorSituacao: contar(ags, 'Situacao'),
    modo: cfg('MODO_OPERACAO')
  };
}

function linkPainel() {
  var url = ScriptApp.getService().getUrl();
  if (!url) return '';
  return 'Painel: ' + url + '?chave=' + segredo('API_TOKEN');
}


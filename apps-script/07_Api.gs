/**
 * Porta de entrada do sistema pela web.
 *
 * Serve duas coisas no mesmo endereço:
 *  - o painel administrativo (quando você abre no navegador com a chave);
 *  - a ponte com o GitHub, que busca o trabalho e devolve as artes prontas.
 *
 * Tudo é protegido por uma chave secreta. Sem a chave, não passa nada.
 */

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.inscricao) return paginaDeInscricao();   // página pública das bandas
  if (!p.acao) return paginaDoPainel(p.chave);

  if (!chaveValida(p.chave)) return json({ ok: false, erro: 'chave inválida' });

  try {
    switch (p.acao) {
      case 'ping':     return json({ ok: true, quando: new Date().toISOString() });
      case 'jobs':     return json({ ok: true, jobs: jobsDeArtes(Number(p.limite || 3)) });
      case 'arquivo':  return json({ ok: true, arquivo: arquivoEmBase64(p.id) });
      case 'estado':   return json({ ok: true, estado: estadoDoSistema() });
      case 'link_artes': return json({ ok: true, link: linkDasArtes() });
      case 'diag':     return json({ ok: true, horarios: diagnosticoHorarios() });
      default:         return json({ ok: false, erro: 'ação desconhecida: ' + p.acao });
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
      case 'artes_prontas':
        return json({ ok: true, resultado:
          registrarArtesProntas(corpo.id, corpo.artes, corpo.avisos, corpo.fotos) });
      case 'falha_artes':
        return json({ ok: true, resultado: registrarFalhaDeArtes(corpo.id, corpo.erro) });
      case 'conectar_instagram':
        return json({ ok: true, resultado: configurarInstagram(corpo.token, corpo.business_id, corpo.ig_user_id) });
      case 'testar_instagram':
        return json({ ok: true, resultado: testarInstagram() });
      case 'frequencia_publicacao':
        return json({ ok: true, resultado: frequenciaDaPublicacao(corpo.minutos) });
      case 'conectar_github':
        return json({ ok: true, resultado: configurarGithub(corpo.token, corpo.repo) });
      case 'disparar_oficina':
        return json({ ok: true, resultado: dispararOficina() });
      case 'relatorio':
        // O mesmo relatório do painel, pela API. Serve para conferir o arquivo sem
        // depender do navegador, e para quem quiser automatizar o envio dele.
        return json({ ok: true, resultado: painelRelatorio(corpo.chave, corpo.periodo, corpo.de, corpo.ate) });
      case 'refazer':
        // `manter_caminho` reaproveita o mesmo tratamento, para quando o que mudou
        // foi o sistema e não a vontade sobre a arte.
        return json({ ok: true, resultado:
          refazerArtes(corpo.id, corpo.peca || '', corpo.manter_caminho === true) });
      case 'limpar_pastas_mortas':
        // Sem a palavra exata, só CONTA o que apagaria. Ver limparPastasMortas.
        return json({ ok: true, resultado:
          limparPastasMortas(corpo.chave, corpo.confirmacao) });
      case 'limpar_base':
        // Apaga TODOS os dados das bandas. Pede a palavra exata além da chave —
        // ver limparBase, em 10_Painel.gs.
        return json({ ok: true, resultado:
          limparBase(corpo.chave, corpo.confirmacao) });
      case 'cancelar_programacao':
        // Cancela a programação inteira e tira as publicações dela da fila. Existe
        // para limpar inscrição de teste sem precisar abrir o painel.
        return json({ ok: true, resultado: cancelarProgramacao(corpo.id) });
      case 'baixar_foto':
        return json({ ok: true, arquivo:
          painelBaixarFoto(corpo.chave, corpo.id, corpo.indice, corpo.qual) });
      case 'fotos':
        return json({ ok: true, fotos: painelFotos(corpo.chave, corpo.id) });
      case 'substituir_foto':
        return json({ ok: true, fotos:
          painelSubstituirFoto(corpo.chave, corpo.id, corpo.indice, corpo.arquivo) });
      case 'restaurar_foto':
        return json({ ok: true, fotos:
          painelRestaurarFoto(corpo.chave, corpo.id, corpo.indice) });
      case 'historico_fotos':
        return json({ ok: true, historico: painelHistoricoDeFotos(corpo.chave, corpo.id) });
      case 'destravar':
        return json({ ok: true, resultado: destravarProducao() });
      case 'recalcular':
        return json({ ok: true, resultado: recalcularProgramacao(corpo.id) });
      case 'aprovar':
        return json({ ok: true, resultado: aprovarProgramacao(corpo.id) });
      case 'cancelar_post':
        return json({ ok: true, resultado: painelCancelarPost(corpo.chave, corpo.post_id) });
      case 'definir_link_artes':
        // O link da pasta do Drive que a página de inscrição mostra às bandas.
        return json({ ok: true, resultado:
          painelDefinirLinkDasArtes(corpo.chave, corpo.link) });
      case 'definir_config':
        return json({ ok: true, resultado: definirCfg(corpo.nome, corpo.valor) });
      case 'adiantar_post':
        return json({ ok: true, resultado: adiantarPost(corpo.post_id) });
      case 'publicar_agora':
        return json({ ok: true, resultado: publicarVencidos() });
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
      case 'listar_posts':
        return json({ ok: true, posts: linhas(ABA.AGENDAMENTOS).map(function (a) {
          return { id: a.PostId, canal: a.Canal, opcao: a.Opcao, quando: a.QuandoISO,
            situacao: a.Situacao, midia: a.IgMediaId, erro: a.Erro, url: a.ArquivoUrl };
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

/** Entrega para o GitHub o que precisa virar arte, e marca como "em produção". */
function jobsDeArtes(limite) {
  // A SEGUNDA TRAVA, na porta por onde a oficina pede trabalho.
  //
  // A primeira, em cutucarGithub, impede o sistema de ACORDAR a oficina. Esta
  // impede a oficina de receber trabalho mesmo quando ela acorda por outro
  // caminho — alguém apertando o botão no GitHub, um agendamento esquecido, uma
  // execução que ficou na fila. Sem trabalho para pegar, ela roda e não faz nada.
  //
  // Duas travas para a mesma coisa é de propósito: a primeira vez que este motor
  // foi desligado, UMA trava não bastou, e o sistema produziu arte por 17 dias
  // achando que estava parado.
  if (!MOTOR_DE_ARTES_LIGADO) return [];

  return comTrava('jobsDeArtes', function () {
    var saida = [];
    var pendentes = linhas(ABA.PROGRAMACOES).filter(function (p) {
      return p.Situacao === SIT.AGUARDANDO_ARTES;
    }).slice(0, limite || 3);

    pendentes.forEach(function (p) {
      var arquivos = {};
      try { arquivos = JSON.parse(p.Artes || '{}').recebidos || {}; } catch (x) { arquivos = {}; }
      var data = paraData(p.DataShow);
      saida.push({
        id: p.ID,
        banda: String(p.Banda).toUpperCase(),
        dia: fmt(data, 'dd'),
        mes: MESES[data.getMonth()],
        mesAbrev: MESES_ABREV[data.getMonth()],
        diaSemana: String(p.DiaSemana || DIAS_SEMANA[data.getDay()]),
        // Havendo versão editada à mão, é ELA que vai para a produção. Esta é a
        // única linha que faz a regra de prioridade valer, e é por isso que
        // produzir de novo não desfaz uma edição manual.
        fotos: (arquivos.fotos || []).map(function (f) {
          var vale = arquivoValidoDaFoto(f);
          return { id: vale.id, nome: vale.nome, manual: vale.manual };
        }),
        logo: arquivos.logo ? { id: arquivos.logo.id, nome: arquivos.logo.nome } : null,
        juntar: arquivos.juntar === true,
        couvert: String(arquivos.couvert || ''),
        tentativa: Number(arquivos.tentativa || 1)
      });
      gravarCampos(ABA.PROGRAMACOES, p._linha, { Situacao: SIT.GERANDO_ARTES, Erro: '' });
      registrar('INFO', p.ID, 'ARTES_EM_PRODUCAO', 'Entregue ao GitHub para produção.');
    });
    return saida;
  });
}

/** Devolve um arquivo do Drive em base64, só para quem tem a chave. */
function arquivoEmBase64(fileId) {
  var arq = DriveApp.getFileById(fileId);
  var blob = arq.getBlob();
  if (blob.getBytes().length > 18 * 1024 * 1024) {
    throw new Error('Arquivo grande demais: ' + arq.getName());
  }
  return {
    nome: arq.getName(),
    tipo: blob.getContentType(),
    conteudo: Utilities.base64Encode(blob.getBytes())
  };
}

function registrarFalhaDeArtes(programacaoId, erro) {
  var prog = acharProgramacao(programacaoId);
  if (!prog) throw new Error('Programação não encontrada: ' + programacaoId);
  gravarCampos(ABA.PROGRAMACOES, prog._linha,
    { Situacao: SIT.ERRO_ARTES, Erro: String(erro || '').slice(0, 900) });
  registrar('ERRO', programacaoId, 'ARTES_FALHARAM', erro);
  notificar('Não consegui produzir as artes: ' + prog.Banda,
    'A produção das artes de ' + prog.Banda + ' falhou.\n\n' +
    'Motivo: ' + erro + '\n\n' +
    'Nada foi agendado nem publicado. O caso mais comum é foto de baixa qualidade ou ' +
    'arquivo que não é imagem. Pelo painel você pode mandar tentar de novo.\n\n' + linkPainel(),
    programacaoId);
  return true;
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
    instagramConectado: igConfigurado(),
    publicandoDeVerdade: cfgSim('PUBLICAR_DE_VERDADE'),
    modo: cfg('MODO_OPERACAO')
  };
}

function linkPainel() {
  var url = ScriptApp.getService().getUrl();
  if (!url) return '';
  return 'Painel: ' + url + '?chave=' + segredo('API_TOKEN');
}

/** Diagnóstico dos horários: mostra o que está na CONFIG e como o sistema entendeu. */
function diagnosticoHorarios() {
  var saida = {};
  ['HORARIO_INICIAL', 'HORARIO_LIMITE', 'INTERVALO_FEED_HORAS', 'ANTECEDENCIA_DIAS'].forEach(function (c) {
    var bruto = cfg(c);
    saida[c] = {
      valor: String(bruto),
      tipo: Object.prototype.toString.call(bruto),
      interpretado: /HORARIO/.test(c) ? JSON.stringify(paraHora(bruto)) : String(Number(bruto))
    };
  });
  return saida;
}

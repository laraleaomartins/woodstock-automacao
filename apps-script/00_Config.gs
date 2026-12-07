/**
 * Automação Woodstock — configurações centrais.
 * Nada aqui precisa ser editado no dia a dia: os valores ficam na aba CONFIG da
 * planilha e no painel. Este arquivo só define os padrões e os nomes.
 */

var NOME_PASTA_RAIZ = 'WOODSTOCK-ARTES';
var TZ = 'America/Sao_Paulo';

/** Abas da planilha de controle. */
var ABA = {
  PROGRAMACOES: 'PROGRAMACOES',
  AGENDAMENTOS: 'AGENDAMENTOS',
  CONFIG: 'CONFIG',
  LOGS: 'LOGS'
};

// 'Concluida' é a única coluna que NÃO vem da banda: é marca de quem mexe no
// painel, dizendo que o trabalho daquele show já foi feito. Vazia quer dizer não
// concluída, e é assim que toda inscrição nasce.
var COL_PROGRAMACOES = ['ID', 'RecebidoEm', 'Banda', 'Telefone', 'InstagramBanda', 'DataShow',
  'HoraShow', 'DiaSemana', 'PastaId', 'Situacao', 'Modo', 'Artes', 'Legendas', 'Erro', 'Avisos',
  'RespostaId', 'AtualizadoEm', 'Concluida'];

var COL_AGENDAMENTOS = ['PostId', 'ProgramacaoId', 'Banda', 'Canal', 'Opcao', 'ArquivoUrl',
  'Legenda', 'QuandoISO', 'Situacao', 'IgMediaId', 'Tentativas', 'Erro', 'AtualizadoEm'];

var COL_LOGS = ['Quando', 'Nivel', 'Programacao', 'Evento', 'Detalhe'];

/** Situações possíveis de uma programação. */
var SIT = {
  AGUARDANDO_ARTES: 'AGUARDANDO_ARTES',
  GERANDO_ARTES: 'GERANDO_ARTES',
  ERRO_ARTES: 'ERRO_ARTES',
  AGUARDANDO_APROVACAO: 'AGUARDANDO_APROVACAO',
  APROVADA: 'APROVADA',
  AGENDADA: 'AGENDADA',
  CONCLUIDA: 'CONCLUIDA',
  REPROVADA: 'REPROVADA',
  PAUSADA: 'PAUSADA',
  CANCELADA: 'CANCELADA'
};

/** Situações possíveis de um post agendado. */
var SIT_POST = {
  AGENDADO: 'AGENDADO',
  PUBLICADO: 'PUBLICADO',
  FALHA: 'FALHA',
  CANCELADO: 'CANCELADO',
  PAUSADO: 'PAUSADO'
};

/**
 * Padrões da aba CONFIG. A descrição é o que aparece no painel, por isso está em
 * linguagem de quem usa, não de quem programa.
 */
var CONFIG_PADRAO = [
  ['MODO_OPERACAO', 'APROVACAO',
   'Como cada inscrição nova nasce. O painel mostra e deixa mudar, uma a uma.'],
  ['PERFIL_OFICIAL', '@woodstockrockbar',
   'Perfil do bar citado na página de inscrição.'],
  ['EMAIL_NOTIFICACAO', '',
   'Para onde vão os avisos. Em branco usa o e-mail dono da planilha.'],
  ['COUVERT_FIXO', '15',
   'Valor do couvert, igual para todos os shows. A página de inscrição só mostra; quem decide é este valor. Trocar aqui muda a página na hora.'],
  ['LINK_DRIVE_ARTES', '',
   'Link da pasta do Drive onde as artes prontas ficam. Aparece na página de inscrição, no alto e na tela de "inscrição recebida". Em branco, nada é mostrado.']
];

/** Lê um valor da aba CONFIG, com o padrão como rede de segurança. */
function cfg(chave) {
  var cache = CacheService.getScriptCache();
  var achado = cache.get('cfg_' + chave);
  if (achado !== null) return achado;
  // Antes da instalação a planilha ainda não existe: aqui isso não é erro, é só
  // motivo para usar o valor padrão.
  try {
    var valores = aba(ABA.CONFIG).getDataRange().getValues();
    for (var i = 1; i < valores.length; i++) {
      if (String(valores[i][0]).trim() === chave) {
        // A planilha converte "08:00" num valor de hora e devolve um objeto de data
        // de 1899. Virar texto aqui daria "Sat Dec 30 1899 08:00:00...", e quem lesse
        // isso entenderia qualquer coisa. Então formata de volta para HH:mm.
        var bruto = valores[i][1];
        var v = (Object.prototype.toString.call(bruto) === '[object Date]')
          ? Utilities.formatDate(bruto, TZ, 'HH:mm')
          : String(bruto).trim();
        cache.put('cfg_' + chave, v, 60);
        return v;
      }
    }
  } catch (e) {
    console.log('CONFIG ainda não existe; usando o padrão de ' + chave);
  }
  for (var j = 0; j < CONFIG_PADRAO.length; j++) {
    if (CONFIG_PADRAO[j][0] === chave) return CONFIG_PADRAO[j][1];
  }
  return '';
}

function definirCfg(chave, valor) {
  var planilha = aba(ABA.CONFIG);
  planilha.getRange(2, 2, Math.max(planilha.getLastRow() - 1, 1), 1).setNumberFormat('@');
  var valores = planilha.getDataRange().getValues();
  for (var i = 1; i < valores.length; i++) {
    if (String(valores[i][0]).trim() === chave) {
      planilha.getRange(i + 1, 2).setValue(valor);
      CacheService.getScriptCache().remove('cfg_' + chave);
      return true;
    }
  }
  planilha.appendRow([chave, valor, '(criada pelo painel)']);
  CacheService.getScriptCache().remove('cfg_' + chave);
  return true;
}

/** Segredos ficam nas propriedades do script, nunca na planilha nem em log. */
function segredo(chave) {
  return PropertiesService.getScriptProperties().getProperty(chave) || '';
}

/**
 * O link da pasta do Drive onde as bandas vão buscar as artes prontas.
 *
 * Vive na CONFIG e não nos segredos de propósito: ele é feito para ser público —
 * é o endereço que vai na página de inscrição, que qualquer um abre. Guardar na
 * CONFIG é o que deixa a dona do bar trocar o link pelo painel sem mexer em código.
 *
 * Devolve vazio quando não há link, e a página de inscrição então não mostra nada:
 * é melhor não prometer um lugar do que mandar a banda para um endereço quebrado.
 */
function linkDasArtes() {
  var bruto = String(cfg('LINK_DRIVE_ARTES') || '').trim();
  return /^https:\/\//i.test(bruto) ? bruto : '';
}

function definirSegredo(chave, valor) {
  PropertiesService.getScriptProperties().setProperty(chave, valor);
}

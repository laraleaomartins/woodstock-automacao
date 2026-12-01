/**
 * Fotografa o comportamento do painel e da página de inscrição, por baixo.
 *
 * PARA QUE SERVE: provar que uma limpeza no código não mudou nada do que o painel
 * e a página fazem. Roda antes de mexer, roda de novo depois, e os dois arquivos
 * têm de ser idênticos — a comparação é linha a linha, não "parece igual".
 *
 * Fotografa o que o servidor RESPONDE, e não como ele está escrito por dentro:
 * os dados que o painel recebe para desenhar a tela, o texto da ficha, a lista de
 * arquivos de uma banda, o que entra no .zip, o relatório, a página que a banda
 * abre e o que cada porta de entrada aceita. Se tudo isso continua igual, as duas
 * telas continuam iguais.
 *
 * O que é apagado antes de comparar: data, hora e identificadores sorteados, que
 * mudam a cada execução e não dizem nada sobre comportamento.
 *
 * uso: node tests/fotografia.mjs antes.json
 */

import fs from 'node:fs';
import { criarAmbiente } from './ambiente_falso.mjs';

const SAIDA = process.argv[2] || 'fotografia.json';
const CHAVE = 'chave-de-teste';

const emDias = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(0, 0, 0, 0);
  return d;
};
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const imagem = (nome, tipo = 'image/jpeg') => ({
  nome, tipo,
  // 1x1 branco, só para existir um arquivo de verdade.
  conteudo: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
});

/** Tira o que muda a cada execução: datas, horas e sorteios. */
function semVolatil(valor) {
  return JSON.parse(JSON.stringify(valor, (chave, v) => {
    if (typeof v !== 'string') return v;
    return v
      .replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z?/g, '<momento>')
      .replace(/\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/g, '<momento>')
      .replace(/\d{4}-\d{2}-\d{2}/g, '<data>')
      .replace(/\d{2}\/\d{2}\/\d{4}/g, '<data>')
      .replace(/\b\d{2}[A-Z]{3}_/g, '<dia>_')
      .replace(/web-[a-z0-9]+/g, '<envio>')
      .replace(/arq-[\w.]+-[a-z0-9]+/g, '<arquivo>');
  }));
}

const { contexto: ctx } = criarAmbiente();

// ---------------------------------------------------------- dados de partida

const inscricoes = [
  { banda: 'Os Bossais', instagram: '@osbossais', couvert: '20', fotos: 2, logo: true,
    tributo: '', colab: '' },
  { banda: 'Trio da Serra', instagram: '@triodaserra', couvert: '25', fotos: 1, logo: false,
    tributo: 'Legião Urbana', colab: '@parceiro' }
];

const criadas = inscricoes.map((i, n) => {
  const r = ctx.receberInscricao({
    idEnvio: 'web-fixo-' + n,
    banda: i.banda,
    telefone: '(62) 98888-777' + n,
    data: iso(emDias(10 + n)),
    hora: '21:00',
    instagram: i.instagram,
    couvert: i.couvert,
    pediuTributo: !!i.tributo,
    tributo: i.tributo,
    pediuColab: !!i.colab,
    colabs: i.colab ? [i.colab] : [],
    fotos: Array.from({ length: i.fotos }, (_, k) => imagem('f' + k + '.jpg')),
    logo: i.logo ? imagem('logo.png', 'image/png') : null
  });
  if (!r.ok) throw new Error('a inscrição de exemplo foi recusada: ' + JSON.stringify(r.problemas));
  return r.id;
});

// ---------------------------------------------------------- a fotografia

const tentar = (oque, fn) => {
  try { return fn(); } catch (e) { return { ERRO: String(e.message) }; }
};

const paginaDaBanda = ctx.doGet({ parameter: { inscricao: '1' } })._html;

const foto = {
  'o painel carrega': tentar('painelCarregar', () => ctx.painelCarregar(CHAVE)),

  'a ficha em texto': criadas.map((id) =>
    tentar('ficha', () => ctx.fichaEmTextoDoServidor(ctx.acharProgramacao(id)))),

  'os arquivos de cada banda': criadas.map((id) =>
    tentar('fotos', () => ctx.painelFotos(CHAVE, id))),

  'as prévias de cada banda': criadas.map((id) =>
    tentar('previas', () => (ctx.painelPreviasDaProgramacao(CHAVE, id) || [])
      .map((p) => ({ nome: p.nome, qual: p.qual, temImagem: !!p.imagem })))),

  'baixar uma foto': tentar('baixar', () => {
    const a = ctx.painelBaixarFoto(CHAVE, criadas[0], 0, '');
    return { nome: a.nome, tipo: a.tipo, temConteudo: !!a.conteudo };
  }),

  'baixar todas': tentar('baixarTodas', () => {
    const z = ctx.painelBaixarFotosTodas(CHAVE, criadas[0]);
    return { nome: z.nome, tipo: z.tipo, temConteudo: !!z.conteudo };
  }),

  'o .zip do período': tentar('exportar', () => {
    const r = ctx.painelExportarTudo(CHAVE, iso(emDias(-30)), iso(emDias(1)));
    return { bandas: r.bandas, partes: r.partes.map((p) => p.nome), falhas: r.falhas };
  }),

  'o relatório em PDF': tentar('relatorio', () => {
    const r = ctx.painelRelatorio(CHAVE, 'MENSAL');
    return { nome: r.nome, tipo: r.tipo, temConteudo: !!r.conteudo };
  }),

  'a pasta das artes': tentar('link', () => {
    ctx.painelDefinirLinkDasArtes(CHAVE, 'https://drive.google.com/drive/folders/EXEMPLO');
    const posto = ctx.linkDasArtes();
    const naPagina = ctx.doGet({ parameter: { inscricao: '1' } })._html.indexOf(posto) > 0;
    ctx.painelDefinirLinkDasArtes(CHAVE, '');
    return { guardado: posto, apareceNaPagina: naPagina, apagaEmBranco: ctx.linkDasArtes() === '' };
  }),

  'corrigir um campo': tentar('editar', () =>
    ctx.painelEditarCampo(CHAVE, criadas[0], 'instagram', '@novoarroba')),

  'a página que a banda abre': {
    tamanho: paginaDaBanda.length,
    campos: (paginaDaBanda.match(/id="[a-zA-Z0-9]+"/g) || []).sort(),
    textos: (paginaDaBanda.match(/<(h1|h2|label|button)[^>]*>([^<]{3,80})/g) || []).sort()
  },

  'as portas de entrada': {
    get: tentar('get', () => ['ping', 'estado', 'link_artes', 'arquivo', 'nao_existe']
      .map((a) => a + ': ' + ctx.doGet({ parameter: { acao: a, chave: CHAVE } })._texto)),
    recusaSemChave: ctx.doGet({ parameter: { acao: 'estado', chave: 'errada' } })._texto
  },

  'a inscrição recusa o que tem de recusar': [
    { sem: 'banda', r: ctx.receberInscricao({ idEnvio: 'x1', telefone: '(62) 9', data: iso(emDias(5)), hora: '20:00', instagram: '@x', couvert: '10', fotos: [imagem('f.jpg')] }) },
    { sem: 'foto', r: ctx.receberInscricao({ idEnvio: 'x2', banda: 'B', telefone: '(62) 9', data: iso(emDias(5)), hora: '20:00', instagram: '@x', couvert: '10', fotos: [] }) },
    { sem: 'couvert', r: ctx.receberInscricao({ idEnvio: 'x3', banda: 'B', telefone: '(62) 9', data: iso(emDias(5)), hora: '20:00', instagram: '@x', daPagina: true, fotos: [imagem('f.jpg')] }) },
    { isca: 'robô', r: ctx.receberInscricao({ sobrenome: 'robo', banda: 'B' }) }
  ],

  'excluir uma inscrição': tentar('excluir', () => ({
    semPalavra: tentar('', () => ctx.painelExcluirInscricao(CHAVE, criadas[1], 'talvez')),
    comPalavra: ctx.painelExcluirInscricao(CHAVE, criadas[1], 'EXCLUIR'),
    sobraram: ctx.painelCarregar(CHAVE).programacoes.length
  }))
};

fs.writeFileSync(SAIDA, JSON.stringify(semVolatil(foto), null, 1) + '\n');
console.log('fotografia gravada em ' + SAIDA);

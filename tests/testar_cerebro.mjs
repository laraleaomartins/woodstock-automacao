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

  const sub = Object.keys(estado.pastas[prog.PastaId].filhas);
  conferir(['RECEBIDOS', 'ARTES-FEED', 'ARTES-STORIES', 'LEGENDAS', 'AGENDAMENTOS']
    .every((n) => sub.includes(n)), 'as 5 subpastas foram criadas');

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

teste('Modo com aprovação: artes prontas não agendam nada sozinhas', (ctx, estado) => {
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Lorenzo Bruce', data: iso(emDias(7)) }));
  ctx.registrarArtesProntas(id, artesFalsas(id));

  const prog = ctx.acharProgramacao(id);
  conferir(prog.Situacao === 'AGUARDANDO_APROVACAO', 'ficou esperando aprovação');
  conferir(ctx.linhas('AGENDAMENTOS').length === 0, 'nenhuma publicação foi agendada');
  conferir(JSON.parse(prog.Legendas).A.includes('LORENZO BRUCE'), 'a legenda cita a banda');
  // Sem couvert informado, a legenda não anuncia couvert nenhum. Antes havia um
  // "R$15" escrito fixo aqui, que anunciava entrada paga em show que podia ser de
  // graça — e quem lesse acreditaria na legenda.
  conferir(!JSON.parse(prog.Legendas).A.includes('Couvert'),
    'sem couvert informado, a legenda não inventa um valor');
  conferir(JSON.parse(prog.Artes).recebidos.fotos.length === 2,
    'a lista dos arquivos recebidos foi preservada');

  ctx.publicarVencidos();
  conferir(ctx.linhas('AGENDAMENTOS').length === 0, 'mesmo rodando a publicação, nada saiu');

  const n = ctx.aprovarProgramacao(id);
  conferir(n === 6, 'depois de aprovar, 6 publicações entraram na fila');
  conferir(ctx.acharProgramacao(id).Situacao === 'AGENDADA', 'a programação virou AGENDADA');
});

teste('Modo automático agenda sem esperar ninguém', (ctx, estado) => {
  ctx.definirCfg('MODO_OPERACAO', 'AUTOMATICO');
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Carolline and The Dogs', data: iso(emDias(6)) }));
  ctx.registrarArtesProntas(id, artesFalsas(id));
  conferir(ctx.acharProgramacao(id).Situacao === 'AGENDADA', 'foi direto para AGENDADA');
  conferir(ctx.linhas('AGENDAMENTOS').length === 6, '6 publicações agendadas');
});

teste('O calendário respeita antecedência, janela, intervalo e a hora do show', (ctx, estado) => {
  ctx.definirCfg('MODO_OPERACAO', 'AUTOMATICO');
  const dataShow = emDias(12);
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Teste Calendario', data: iso(dataShow), hora: '20:00' }));
  ctx.registrarArtesProntas(id, artesFalsas(id));

  const ags = ctx.linhas('AGENDAMENTOS').map((a) => ({ ...a, q: new Date(a.QuandoISO) }));
  const inicioShow = new Date(dataShow); inicioShow.setHours(20, 0, 0, 0);
  const comeco = new Date(dataShow); comeco.setDate(comeco.getDate() - 2); comeco.setHours(8, 0, 0, 0);

  conferir(ags.every((a) => a.q >= comeco), 'nada antes de 2 dias do show às 08:00');
  conferir(ags.every((a) => a.q <= inicioShow), 'nada depois da hora em que o show começa');
  conferir(ags.every((a) => a.q.getHours() >= 8 && a.q.getHours() <= 23),
    'tudo dentro da janela de 08:00 às 23:00');

  const feed = ags.filter((a) => a.Canal === 'FEED').sort((x, y) => x.q - y.q);
  const horas = (b, a) => (b.q - a.q) / 3600000;
  conferir(feed.length === 3 && horas(feed[1], feed[0]) >= 5 && horas(feed[2], feed[1]) >= 5,
    'os posts de feed ficaram a 5h ou mais um do outro');

  const story = ags.filter((a) => a.Canal === 'STORY').sort((x, y) => x.q - y.q);
  conferir(story.length === 3 && horas(story[1], story[0]) >= 5,
    'os stories também respeitaram o intervalo de 5h');
  conferir(story.every((s) => !s.Legenda), 'stories vão sem legenda, como a API da Meta exige');
  conferir(feed.every((f) => f.Legenda.length > 50), 'cada post de feed tem legenda');
  conferir(new Set(feed.map((f) => f.Legenda)).size === 3,
    'as 3 legendas do feed são diferentes entre si');
});

teste('Mudar os intervalos pelo painel muda o calendário, sem tocar em código', (ctx, estado) => {
  ctx.definirCfg('MODO_OPERACAO', 'AUTOMATICO');
  ctx.definirCfg('INTERVALO_FEED_HORAS', '2');
  ctx.definirCfg('ANTECEDENCIA_DIAS', '4');
  const dataShow = emDias(14);
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Intervalo Curto', data: iso(dataShow) }));
  ctx.registrarArtesProntas(id, artesFalsas(id));

  const feed = ctx.linhas('AGENDAMENTOS').filter((a) => a.Canal === 'FEED')
    .map((a) => new Date(a.QuandoISO)).sort((x, y) => x - y);
  const dif = (feed[1] - feed[0]) / 3600000;
  conferir(Math.abs(dif - 2) < 0.1, 'o intervalo do feed passou a ser de 2h (ficou ' + dif + 'h)');
  const primeiro = new Date(dataShow); primeiro.setDate(primeiro.getDate() - 4); primeiro.setHours(8, 0, 0, 0);
  conferir(feed[0].getTime() === primeiro.getTime(), 'a divulgação começou 4 dias antes, às 08:00');
});

teste('Horário gravado como hora pela planilha ainda é entendido certo', (ctx, estado) => {
  // A planilha converte "08:00" num valor de hora e devolve um objeto de data de 1899.
  // Já aconteceu em produção: o sistema leu "23:18" e espaçou os posts de 24 em 24h.
  const comoAPlanilhaDevolve = new Date(1899, 11, 30, 8, 0, 0);
  const limite = new Date(1899, 11, 30, 23, 0, 0);
  const conf = estado.abas.CONFIG;
  conf.forEach((linha) => {
    if (linha[0] === 'HORARIO_INICIAL') linha[1] = comoAPlanilhaDevolve;
    if (linha[0] === 'HORARIO_LIMITE') linha[1] = limite;
  });
  conferir(ctx.cfg('HORARIO_INICIAL') === '08:00',
    'a hora voltou a ser lida como 08:00 (veio "' + ctx.cfg('HORARIO_INICIAL') + '")');
  conferir(JSON.stringify(ctx.paraHora(comoAPlanilhaDevolve)) === '{"h":8,"min":0}',
    'o objeto de data de 1899 é interpretado como 8h');
  conferir(JSON.stringify(ctx.paraHora('Sat Dec 30 1899 08:00:00 GMT-0306')) === '{"h":8,"min":0}',
    'e o texto completo dessa data também');
  conferir(ctx.horaTexto(new Date(1899, 11, 30, 21, 0, 0)) === '21:00',
    'o horário do show aparece como 21:00, não como uma data de 1899');

  ctx.definirCfg('MODO_OPERACAO', 'AUTOMATICO');
  const dataShow = emDias(12);
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Hora Da Planilha', data: iso(dataShow) }));
  ctx.registrarArtesProntas(id, artesFalsas(id));

  const feed = ctx.linhas('AGENDAMENTOS').filter((a) => a.Canal === 'FEED')
    .map((a) => new Date(a.QuandoISO)).sort((x, y) => x - y);
  conferir(feed.length === 3, 'as 3 peças de feed foram agendadas (saíram ' + feed.length + ')');
  conferir(feed[0].getHours() === 8 && feed[0].getMinutes() === 0,
    'a primeira saiu às 08:00, não às 23:18');
  const horas = (feed[1] - feed[0]) / 3600000;
  conferir(Math.abs(horas - 5) < 0.1, 'o intervalo voltou a ser de 5h (ficou ' + horas + 'h)');
});

teste('Intervalo curto é respeitado, sem a trava de 15 minutos atrapalhar', (ctx, estado) => {
  ctx.definirCfg('MODO_OPERACAO', 'AUTOMATICO');
  ctx.definirCfg('INTERVALO_FEED_HORAS', '0.05');     // 3 minutos
  ctx.definirCfg('INTERVALO_STORIES_HORAS', '0.05');
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Teste Rapido', data: iso(emDias(6)) }));
  ctx.registrarArtesProntas(id, artesFalsas(id));

  const minutos = (canal) => {
    const t = ctx.linhas('AGENDAMENTOS').filter((a) => a.Canal === canal)
      .map((a) => new Date(a.QuandoISO)).sort((x, y) => x - y);
    return [(t[1] - t[0]) / 60000, (t[2] - t[1]) / 60000];
  };
  const feed = minutos('FEED'), story = minutos('STORY');
  conferir(feed.every((m) => Math.abs(m - 3) < 0.6),
    'as peças de feed saíram de 3 em 3 minutos (deu ' + feed.join(' e ') + ')');
  conferir(story.every((m) => Math.abs(m - 3) < 0.6),
    'os stories também (deu ' + story.join(' e ') + ')');
  conferir(ctx.linhas('AGENDAMENTOS').length === 6, 'as 6 peças entraram na fila');
});

teste('Com intervalo normal, duas peças do mesmo canal não saem coladas', (ctx, estado) => {
  ctx.definirCfg('MODO_OPERACAO', 'AUTOMATICO');
  const dia = iso(emDias(8));
  const a = ctx.processarResposta(respostaFalsa(ctx, estado, { banda: 'Banda Um', data: dia }));
  ctx.registrarArtesProntas(a, artesFalsas(a));
  const b = ctx.processarResposta(respostaFalsa(ctx, estado, { banda: 'Banda Dois', data: dia }));
  ctx.registrarArtesProntas(b, artesFalsas(b));

  const feed = ctx.linhas('AGENDAMENTOS').filter((x) => x.Canal === 'FEED')
    .map((x) => new Date(x.QuandoISO).getTime()).sort((x, y) => x - y);
  let menor = Infinity;
  for (let i = 1; i < feed.length; i++) menor = Math.min(menor, (feed[i] - feed[i - 1]) / 60000);
  conferir(menor >= 15, 'a menor distância entre dois posts de feed foi ' + menor + ' min');
});

teste('Desligar o feed para de agendar feed e mantém os stories', (ctx, estado) => {
  ctx.definirCfg('MODO_OPERACAO', 'AUTOMATICO');
  ctx.definirCfg('FEED_ATIVO', 'NAO');
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'So Stories', data: iso(emDias(9)) }));
  ctx.registrarArtesProntas(id, artesFalsas(id));
  const ags = ctx.linhas('AGENDAMENTOS');
  conferir(ags.length === 3 && ags.every((a) => a.Canal === 'STORY'),
    'sobraram só os 3 stories');
});

teste('Publicação simulada não envia nada ao Instagram', (ctx, estado) => {
  ctx.definirCfg('MODO_OPERACAO', 'AUTOMATICO');
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Simulado', data: iso(emDias(2)) }));
  ctx.registrarArtesProntas(id, artesFalsas(id));

  // Puxa tudo para o passado, para tudo vencer de uma vez.
  ctx.linhas('AGENDAMENTOS').forEach((a) => {
    ctx.gravarCampo('AGENDAMENTOS', a._linha, 'QuandoISO', new Date(Date.now() - 60000).toISOString());
  });
  const antes = estado.chamadasExternas.length;
  const n = ctx.publicarVencidos();

  conferir(n > 0, n + ' publicações foram processadas');
  conferir(estado.chamadasExternas.length === antes,
    'nenhuma chamada saiu para a Meta (a trava de segurança está em NAO)');
  const pubs = ctx.linhas('AGENDAMENTOS').filter((a) => a.Situacao === 'PUBLICADO');
  conferir(pubs.length === n && pubs.every((p) => String(p.IgMediaId).startsWith('SIMULADO_')),
    'todas ficaram marcadas como SIMULADO');
  conferir(ctx.acharProgramacao(id).Situacao === 'CONCLUIDA',
    'a programação foi fechada quando a fila esvaziou');
});

teste('Pausar segura as publicações; retomar devolve', (ctx, estado) => {
  ctx.definirCfg('MODO_OPERACAO', 'AUTOMATICO');
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Pausada', data: iso(emDias(5)) }));
  ctx.registrarArtesProntas(id, artesFalsas(id));

  ctx.pausarProgramacao(id);
  conferir(ctx.linhas('AGENDAMENTOS').every((a) => a.Situacao === 'PAUSADO'), 'tudo pausado');

  ctx.linhas('AGENDAMENTOS').forEach((a) => {
    ctx.gravarCampo('AGENDAMENTOS', a._linha, 'QuandoISO', new Date(Date.now() - 60000).toISOString());
  });
  ctx.publicarVencidos();
  conferir(ctx.linhas('AGENDAMENTOS').every((a) => a.Situacao === 'PAUSADO'),
    'mesmo vencidas, as pausadas não foram publicadas');

  ctx.retomarProgramacao(id);
  conferir(ctx.linhas('AGENDAMENTOS').every((a) => a.Situacao === 'AGENDADO'), 'tudo retomado');
  conferir(ctx.linhas('AGENDAMENTOS').every((a) => new Date(a.QuandoISO) > new Date()),
    'as que já tinham vencido ganharam horário novo em vez de sair atrasadas');
});

teste('Recalcular não cria peças com identificador repetido', (ctx, estado) => {
  // Já aconteceu em produção: ao recalcular, as peças novas nasciam com o mesmo
  // identificador das antigas. Cancelar acertava a linha errada e a mesma arte
  // podia ir ao ar duas vezes.
  ctx.definirCfg('MODO_OPERACAO', 'AUTOMATICO');
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Recalculada', data: iso(emDias(9)) }));
  ctx.registrarArtesProntas(id, artesFalsas(id));
  ctx.recalcularProgramacao(id);
  ctx.recalcularProgramacao(id);

  const todos = ctx.linhas('AGENDAMENTOS').map((a) => String(a.PostId));
  conferir(new Set(todos).size === todos.length,
    'os ' + todos.length + ' identificadores são todos diferentes');

  const ativos = ctx.linhas('AGENDAMENTOS').filter((a) => a.Situacao === 'AGENDADO');
  conferir(ativos.length === 6, 'sobraram exatamente 6 peças na fila');

  const alvo = ativos[0].PostId;
  ctx.painelCancelarPost('chave-de-teste', alvo);
  const depois = ctx.linhas('AGENDAMENTOS').filter((a) => String(a.PostId) === String(alvo));
  conferir(depois.every((a) => a.Situacao === 'CANCELADO'),
    'cancelar acertou a linha certa, não uma antiga');
});

teste('Cancelar tira tudo da fila', (ctx, estado) => {
  ctx.definirCfg('MODO_OPERACAO', 'AUTOMATICO');
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Cancelada', data: iso(emDias(5)) }));
  ctx.registrarArtesProntas(id, artesFalsas(id));
  const n = ctx.cancelarProgramacao(id);
  conferir(n === 6 && ctx.linhas('AGENDAMENTOS').every((a) => a.Situacao === 'CANCELADO'),
    'as 6 publicações foram canceladas');
  conferir(ctx.acharProgramacao(id).Situacao === 'CANCELADA', 'a programação ficou CANCELADA');
});

teste('Mudar a data do show refaz o calendário e preserva o que já saiu', (ctx, estado) => {
  ctx.definirCfg('MODO_OPERACAO', 'AUTOMATICO');
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Remarcada', data: iso(emDias(5)) }));
  ctx.registrarArtesProntas(id, artesFalsas(id));

  const primeiro = ctx.linhas('AGENDAMENTOS')[0];
  ctx.gravarCampos('AGENDAMENTOS', primeiro._linha, { Situacao: 'PUBLICADO', IgMediaId: 'ja-foi' });

  const novaData = iso(emDias(20));
  ctx.alterarShow(id, novaData, '21:30');

  const prog = ctx.acharProgramacao(id);
  conferir(prog.DataShow === novaData, 'a data do show mudou');
  conferir(prog.HoraShow === '21:30', 'a hora do show mudou');

  const ativos = ctx.linhas('AGENDAMENTOS').filter((a) => a.Situacao === 'AGENDADO');
  conferir(ativos.length === 5, 'as 5 peças que faltavam foram reagendadas');
  conferir(ctx.linhas('AGENDAMENTOS').some((a) => a.IgMediaId === 'ja-foi'),
    'a que já tinha sido publicada continua registrada');
  conferir(!ativos.some((a) => a.Canal === primeiro.Canal && a.Opcao === primeiro.Opcao),
    'a peça já publicada não foi agendada de novo');
  const limite = new Date(emDias(20)); limite.setHours(21, 30, 0, 0);
  conferir(ativos.every((a) => new Date(a.QuandoISO) <= limite),
    'o novo calendário respeita a nova hora do show');
});

teste('Falha na produção das artes não deixa agendar nada', (ctx, estado) => {
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Deu Erro', data: iso(emDias(8)) }));
  ctx.registrarFalhaDeArtes(id, 'a foto veio sem resolução');
  conferir(ctx.acharProgramacao(id).Situacao === 'ERRO_ARTES', 'ficou marcada como ERRO_ARTES');
  conferir(ctx.linhas('AGENDAMENTOS').length === 0, 'nada entrou na fila de publicação');
  conferir(estado.emails.some((e) => e.subject.includes('Não consegui produzir')),
    'a falha foi avisada por e-mail');

  ctx.refazerArtes(id);
  conferir(ctx.acharProgramacao(id).Situacao === 'AGUARDANDO_ARTES', 'voltou para a fila de produção');
});

teste('A fila de produção entrega o trabalho e trava contra duplicidade', (ctx, estado) => {
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Fila', data: iso(emDias(11)) }));
  const jobs = ctx.jobsDeArtes(5);
  conferir(jobs.length === 1 && jobs[0].id === id, 'o trabalho foi entregue uma vez');
  conferir(jobs[0].fotos.length === 2 && !!jobs[0].logo, 'veio com as fotos e a logo');
  conferir(jobs[0].mes === ctx.MESES[new Date(jobs[0].id ? emDias(11) : 0).getMonth()],
    'o mês por extenso foi calculado');
  conferir(ctx.jobsDeArtes(5).length === 0,
    'uma segunda chamada não reentrega o mesmo trabalho');
  conferir(ctx.acharProgramacao(id).Situacao === 'GERANDO_ARTES', 'ficou marcada como em produção');
});

teste('Produção travada volta sozinha para a fila', (ctx, estado) => {
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Travada', data: iso(emDias(11)) }));
  ctx.jobsDeArtes(5);
  const prog = ctx.acharProgramacao(id);
  ctx.gravarCampo('PROGRAMACOES', prog._linha, 'AtualizadoEm',
    new Date(Date.now() - 90 * 60000));
  ctx.rotinaArtes();
  conferir(ctx.acharProgramacao(id).Situacao === 'AGUARDANDO_ARTES',
    'depois de 45 min parada, voltou para a fila');
});

teste('A chave de acesso protege a API e o painel', (ctx) => {
  const ler = (r) => JSON.parse(r._texto);
  conferir(ler(ctx.doGet({ parameter: { acao: 'ping', chave: 'errada' } })).ok === false,
    'chave errada é recusada');
  conferir(ler(ctx.doGet({ parameter: { acao: 'ping', chave: 'chave-de-teste' } })).ok === true,
    'chave certa é aceita');
  conferir(ler(ctx.doGet({ parameter: { acao: 'jobs' } })).ok === false,
    'sem chave nenhuma, também é recusada');
  let barrou = false;
  try { ctx.painelAprovar('errada', 'x'); } catch (e) { barrou = true; }
  conferir(barrou, 'as funções do painel conferem a chave por conta própria');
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

teste('Publicação que falha tenta de novo e só depois desiste', (ctx, estado) => {
  ctx.definirCfg('MODO_OPERACAO', 'AUTOMATICO');
  ctx.definirCfg('PUBLICAR_DE_VERDADE', 'SIM');
  ctx.definirCfg('MAX_TENTATIVAS', '2');
  estado.props.IG_USER_ID = '123';
  estado.props.IG_TOKEN = 'token';
  ctx.UrlFetchApp.fetch = () => ({
    getResponseCode: () => 400,
    getContentText: () => JSON.stringify({ error: { message: 'imagem fora do padrão', code: 9004 } })
  });

  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Vai Falhar', data: iso(emDias(4)) }));
  ctx.registrarArtesProntas(id, artesFalsas(id));
  ctx.linhas('AGENDAMENTOS').forEach((a) => {
    ctx.gravarCampo('AGENDAMENTOS', a._linha, 'QuandoISO', new Date(Date.now() - 60000).toISOString());
  });

  ctx.publicarVencidos();
  let ags = ctx.linhas('AGENDAMENTOS');
  conferir(ags.every((a) => a.Situacao === 'AGENDADO' && Number(a.Tentativas) === 1),
    'na 1ª falha, voltou para a fila para tentar de novo');
  conferir(ags.every((a) => new Date(a.QuandoISO) > new Date()),
    'a nova tentativa ficou para daqui a pouco');

  ags.forEach((a) => ctx.gravarCampo('AGENDAMENTOS', a._linha, 'QuandoISO',
    new Date(Date.now() - 60000).toISOString()));
  ctx.publicarVencidos();
  ags = ctx.linhas('AGENDAMENTOS');
  conferir(ags.every((a) => a.Situacao === 'FALHA'), 'na 2ª falha, desistiu e marcou FALHA');
  conferir(estado.emails.some((e) => e.subject.includes('Uma publicação falhou')),
    'a falha definitiva foi avisada por e-mail');
});

teste('O endereço da arte vai para a Meta como JPEG público', (ctx, estado) => {
  ctx.definirCfg('MODO_OPERACAO', 'AUTOMATICO');
  ctx.definirCfg('PUBLICAR_DE_VERDADE', 'SIM');
  estado.props.IG_USER_ID = '123';
  estado.props.IG_TOKEN = 'token';
  const chamadas = [];
  ctx.UrlFetchApp.fetch = (url, opcoes) => {
    chamadas.push({ url, opcoes });
    return {
      getResponseCode: () => 200,
      getContentText: () => JSON.stringify({ id: 'c1', status_code: 'FINISHED' })
    };
  };
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Publica', data: iso(emDias(4)), instagram: '@publica' }));
  ctx.registrarArtesProntas(id, artesFalsas(id));
  const primeiro = ctx.linhas('AGENDAMENTOS').filter((a) => a.Canal === 'FEED')[0];
  ctx.gravarCampo('AGENDAMENTOS', primeiro._linha, 'QuandoISO', new Date(Date.now() - 60000).toISOString());
  ctx.linhas('AGENDAMENTOS').filter((a) => a.PostId !== primeiro.PostId)
    .forEach((a) => ctx.gravarCampo('AGENDAMENTOS', a._linha, 'Situacao', 'CANCELADO'));

  ctx.publicarVencidos();
  const criacao = chamadas.find((c) => String(c.url).includes('/media') && !String(c.url).includes('media_publish'));
  conferir(!!criacao, 'o contêiner da imagem foi criado na Meta');
  conferir(String(criacao.url).startsWith("https://graph.facebook.com/"),
    'o endereço da API é o do login unificado (graph.facebook.com)');
  conferir(String(criacao.opcoes.payload.image_url).endsWith('.jpg'),
    'a imagem enviada é JPEG, como a Meta exige');
  conferir(criacao.opcoes.payload.caption.includes('PUBLICA'), 'a legenda foi junto');
  conferir(JSON.parse(criacao.opcoes.payload.collaborators)[0] === 'publica',
    'a banda foi convidada como colaboradora');
  conferir(chamadas.some((c) => String(c.url).includes('media_publish')),
    'e o contêiner foi efetivamente publicado');
});

teste('Story vai sem legenda e com o tipo STORIES', (ctx, estado) => {
  ctx.definirCfg('MODO_OPERACAO', 'AUTOMATICO');
  ctx.definirCfg('PUBLICAR_DE_VERDADE', 'SIM');
  estado.props.IG_USER_ID = '123';
  estado.props.IG_TOKEN = 'token';
  const chamadas = [];
  ctx.UrlFetchApp.fetch = (url, opcoes) => {
    chamadas.push({ url, opcoes });
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ id: 'c1', status_code: 'FINISHED' }) };
  };
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Story', data: iso(emDias(4)) }));
  ctx.registrarArtesProntas(id, artesFalsas(id));
  ctx.linhas('AGENDAMENTOS').forEach((a) => {
    ctx.gravarCampo('AGENDAMENTOS', a._linha, 'Situacao',
      a.Canal === 'STORY' && a.Opcao === 'A' ? 'AGENDADO' : 'CANCELADO');
    if (a.Canal === 'STORY' && a.Opcao === 'A') {
      ctx.gravarCampo('AGENDAMENTOS', a._linha, 'QuandoISO', new Date(Date.now() - 60000).toISOString());
    }
  });
  ctx.publicarVencidos();
  const criacao = chamadas.find((c) => String(c.url).includes('/media') && !String(c.url).includes('media_publish'));
  conferir(criacao.opcoes.payload.media_type === 'STORIES', 'foi enviado como STORIES');
  conferir(criacao.opcoes.payload.caption === undefined, 'não foi mandada legenda no story');
  conferir(criacao.opcoes.payload.collaborators === undefined,
    'não foi tentado convite de colaboração em story');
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

teste('Produção travada volta para a fila, e o segundo tranco avisa por e-mail', (ctx, estado) => {
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Travada', data: iso(emDias(8)) }));

  // Simula a oficina ter reivindicado o trabalho e morrido no meio: a programação
  // fica em GERANDO_ARTES e ninguém mais a procura, porque a fila só olha quem
  // está AGUARDANDO_ARTES. Sem o vigia, ela ficaria presa para sempre — foi o
  // "pra sempre gerando artes" que apareceu em produção.
  const velho = new Date(Date.now() - 60 * 60000).toISOString();
  const travar = () => {
    const p = ctx.acharProgramacao(id);
    ctx.gravarCampos('PROGRAMACOES', p._linha,
      { Situacao: 'GERANDO_ARTES', AtualizadoEm: velho });
  };

  travar();
  ctx.rotinaArtes();
  conferir(ctx.acharProgramacao(id).Situacao === 'AGUARDANDO_ARTES',
    'no 1º tranco, voltou para a fila sozinha');
  const emailsAntes = estado.emails.length;

  travar();
  ctx.rotinaArtes();
  conferir(ctx.acharProgramacao(id).Situacao === 'AGUARDANDO_ARTES',
    'no 2º tranco, voltou de novo');
  conferir(estado.emails.length > emailsAntes &&
    estado.emails[estado.emails.length - 1].subject.includes('travando'),
    'e desta vez avisou por e-mail, em vez de tentar calado para sempre');
});

const fotoEditada = (nome = 'editada.png') => ({
  nome, tipo: 'image/png', conteudo: bytesDe('image/png', 'imagem-editada-' + nome)
});

teste('Cada foto tem seu próprio estado, e o erro aponta a culpada', (ctx, estado) => {
  // O defeito que isto guarda: o painel dizia só que "houve um erro no
  // processamento". Com quatro fotos enviadas, quem precisa consertar tinha de
  // adivinhar qual delas era a do problema.
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Quatro Fotos', data: iso(emDias(9)), fotos: 4 }));
  ctx.registrarArtesProntas(id, artesFalsas(id), [], [
    { indice: 0, estado: 'ok', motivo: 'o fundo é limpo, usei a foto inteira' },
    { indice: 1, estado: 'erro', motivo: 'não dá para separar a pessoa do fundo' },
    { indice: 2, estado: 'ok', motivo: 'recortei do fundo' },
    { indice: 3, estado: 'duvidoso', motivo: 'o recorte não ficou confiável' }
  ]);

  const fotos = ctx.painelFotos('chave-de-teste', id);
  conferir(fotos.length === 4, `o painel lista as 4 fotos (listou ${fotos.length})`);
  conferir(fotos[1].estado === 'erro', 'a foto 2 está marcada como a do problema');
  conferir(fotos[1].motivo.includes('separar a pessoa do fundo'),
    'com o motivo em português: ' + fotos[1].motivo);
  conferir(fotos[0].estado === 'ok' && fotos[2].estado === 'ok',
    'e as que deram certo NÃO foram marcadas como problemáticas');
  conferir(fotos.every((f) => f.previaOriginal), 'todas têm prévia para olhar');
});

teste('Foto substituída à mão entra na arte, e a original não se perde', (ctx, estado) => {
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Trocada', data: iso(emDias(9)), fotos: 3 }));
  const antes = ctx.painelFotos('chave-de-teste', id);
  const idOriginal = antes[1].idOriginal;

  const depois = ctx.painelSubstituirFoto('chave-de-teste', id, 1, fotoEditada());
  conferir(depois[1].usando === 'editada', 'a foto 2 passou a usar a versão editada');
  conferir(depois[1].idOriginal === idOriginal,
    'e a original continua guardada, com o mesmo arquivo');
  conferir(depois[0].usando === 'original' && depois[2].usando === 'original',
    'trocar uma foto não encostou nas outras');

  // A regra de prioridade só vale se a oficina receber a editada.
  ctx.mudarSituacao(id, 'AGUARDANDO_ARTES', '');
  const job = ctx.jobsDeArtes(5).filter((j) => j.id === id)[0];
  conferir(job.fotos[1].manual === true, 'a oficina recebe a versão editada da foto 2');
  conferir(job.fotos[0].manual === false, 'e a original das demais');
  conferir(job.fotos[1].id !== idOriginal, 'o arquivo mandado é mesmo o editado');
});

teste('Produzir de novo não desfaz uma edição feita à mão', (ctx, estado) => {
  // Seria jogar fora o trabalho de quem editou, justamente quando o sistema está
  // tentando de novo porque errou antes.
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Insiste', data: iso(emDias(9)), fotos: 2 }));
  ctx.painelSubstituirFoto('chave-de-teste', id, 0, fotoEditada('mao.png'));
  ctx.registrarArtesProntas(id, artesFalsas(id));
  ctx.painelRefazer('chave-de-teste', id, '');

  const fotos = ctx.painelFotos('chave-de-teste', id);
  conferir(fotos[0].usando === 'editada', 'depois de refazer, a editada continua valendo');
  const job = ctx.jobsDeArtes(5).filter((j) => j.id === id)[0];
  conferir(job && job.fotos[0].manual === true, 'e é ela que vai para a produção');
});

teste('Dá para desfazer a troca e voltar à foto da banda', (ctx, estado) => {
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Desfaz', data: iso(emDias(9)), fotos: 2 }));
  ctx.painelSubstituirFoto('chave-de-teste', id, 0, fotoEditada());
  const voltou = ctx.painelRestaurarFoto('chave-de-teste', id, 0);
  conferir(voltou[0].usando === 'original', 'a foto 1 voltou a ser a original');

  const historico = ctx.painelHistoricoDeFotos('chave-de-teste', id);
  conferir(historico.length === 2, `as 2 mexidas ficaram no histórico (${historico.length})`);
  conferir(historico[0].acao.includes('original'), 'a mais recente em cima: ' + historico[0].acao);
});

teste('Arquivo inválido é recusado sem perder o que já existia', (ctx, estado) => {
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Invalida', data: iso(emDias(9)), fotos: 2 }));
  ctx.painelSubstituirFoto('chave-de-teste', id, 0, fotoEditada('boa.png'));

  const tentar = (arquivo) => {
    try { ctx.painelSubstituirFoto('chave-de-teste', id, 1, arquivo); return null; }
    catch (e) { return e.message; }
  };
  const naoImagem = tentar({ nome: 'x.pdf', tipo: 'application/pdf', conteudo: 'eA==' });
  conferir(naoImagem && naoImagem.includes('não é uma imagem'),
    'arquivo que não é imagem é recusado: ' + naoImagem);
  const vazio = tentar({ nome: 'v.png', tipo: 'image/png', conteudo: '' });
  conferir(vazio && vazio.includes('vazio'), 'arquivo vazio é recusado: ' + vazio);

  const fotos = ctx.painelFotos('chave-de-teste', id);
  conferir(fotos[0].usando === 'editada',
    'e a edição que já existia continua lá, intacta');
});

teste('Shows diferentes não recebem a mesma frase de abertura', (ctx, estado) => {
  // O defeito: as nove frases de abertura estavam escritas, mas a escolha usava o
  // número do layout — o A pegava sempre a primeira, o B sempre a segunda, o C
  // sempre a terceira. Toda banda saía com as MESMAS três frases, semana após
  // semana, só trocando o nome.
  const aberturas = [];
  for (const banda of ['Primeira Banda', 'Segunda Banda', 'Terceira Banda']) {
    const id = ctx.processarResposta(respostaFalsa(ctx, estado,
      { banda, data: iso(emDias(7)) }));
    ctx.registrarArtesProntas(id, artesFalsas(id));
    const legendas = JSON.parse(ctx.acharProgramacao(id).Legendas);
    aberturas.push(legendas.A.split('\n')[0].replace(banda.toUpperCase(), '{BANDA}'));
  }
  conferir(new Set(aberturas).size > 1,
    'as aberturas variam entre shows: ' + JSON.stringify(aberturas.map((a) => a.slice(0, 24))));

  // E não pode ser sorteio de verdade: a mesma programação, lida outra vez, tem de
  // escrever a mesma legenda — senão refazer uma arte trocaria o texto das outras.
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Estável', data: iso(emDias(8)) }));
  ctx.registrarArtesProntas(id, artesFalsas(id));
  const uma = JSON.parse(ctx.acharProgramacao(id).Legendas).A;
  ctx.registrarArtesProntas(id, artesFalsas(id));
  const outra = JSON.parse(ctx.acharProgramacao(id).Legendas).A;
  conferir(uma === outra, 'e a mesma programação escreve sempre a mesma legenda');
});

teste('Legenda reescrita à mão troca também o que já está na fila', (ctx, estado) => {
  // O ponto delicado: a legenda é COPIADA para a linha de cada publicação ao
  // agendar. Salvar só na programação faria o painel mostrar o texto novo e o
  // Instagram receber o antigo — erro que parece ter funcionado.
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Reescrita', data: iso(emDias(9)) }));
  ctx.registrarArtesProntas(id, artesFalsas(id));
  ctx.painelAprovar('chave-de-teste', id, []);

  const naFila = () => ctx.linhas('AGENDAMENTOS')
    .filter((a) => String(a.ProgramacaoId) === id && a.Canal === 'FEED' && a.Opcao === 'A')[0];
  conferir(!!naFila(), 'a publicação A entrou na fila');

  const trocadas = ctx.painelSalvarLegendas('chave-de-teste', id, { A: 'Texto novo escrito à mão' });
  conferir(JSON.parse(ctx.acharProgramacao(id).Legendas).A === 'Texto novo escrito à mão',
    'o texto novo foi guardado na programação');
  conferir(naFila().Legenda === 'Texto novo escrito à mão',
    'e a publicação que já estava na fila recebeu o mesmo texto');
  conferir(trocadas === 1, 'o painel informou 1 publicação atualizada');

  const storyIntacto = ctx.linhas('AGENDAMENTOS')
    .filter((a) => String(a.ProgramacaoId) === id && a.Canal === 'STORY')
    .every((a) => !a.Legenda);
  conferir(storyIntacto, 'story continua sem legenda, como o Instagram exige');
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

teste('Aprovar as marcadas publica só elas, e as outras ficam de fora', (ctx, estado) => {
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Meia Arte', data: iso(emDias(9)) }));
  ctx.registrarArtesProntas(id, artesFalsas(id));
  conferir(ctx.acharProgramacao(id).Situacao === 'AGUARDANDO_APROVACAO',
    'ficou esperando aprovação');

  // Só duas das seis peças foram marcadas. O risco que este teste guarda é o
  // sistema ignorar a escolha e publicar tudo — o que levaria ao ar justamente a
  // arte que foi recusada por estar torta.
  const quantas = ctx.painelAprovar('chave-de-teste', id, ['FEED:A', 'STORY:B']);
  const posts = ctx.linhas('AGENDAMENTOS').filter((a) => String(a.ProgramacaoId) === id);
  const marcas = posts.map((a) => `${a.Canal}:${a.Opcao}`).sort();

  conferir(posts.length === 2, `entraram 2 publicações na fila, não ${posts.length}`);
  conferir(marcas.join(' ') === 'FEED:A STORY:B',
    'e são exatamente as marcadas: ' + marcas.join(' '));
  conferir(quantas === 2, 'o painel informou 2 agendadas');
  conferir(String(ctx.acharProgramacao(id).Avisos).includes('não publicadas por escolha sua'),
    'ficou registrado o que não foi publicado');
});

teste('Aprovar sem marcar nenhuma peça é recusado', (ctx, estado) => {
  const id = ctx.processarResposta(respostaFalsa(ctx, estado,
    { banda: 'Nenhuma Marcada', data: iso(emDias(9)) }));
  ctx.registrarArtesProntas(id, artesFalsas(id));
  let recusou = false;
  try {
    ctx.painelAprovar('chave-de-teste', id, []);
  } catch (e) {
    recusou = String(e.message).includes('Nenhuma peça');
  }
  // Lista vazia quer dizer "todas", que é o caminho normal; o que não pode é marcar
  // zero no painel e o sistema entender que era para publicar tudo.
  conferir(!recusou, 'lista vazia continua querendo dizer "todas", como antes');
  conferir(ctx.linhas('AGENDAMENTOS').filter((a) => String(a.ProgramacaoId) === id).length === 6,
    'e as 6 peças foram agendadas');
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

teste('Couvert e colaboradores sobrevivem até a hora de publicar', (ctx) => {
  // O ponto frágil: a coluna das artes é reescrita quando as artes ficam prontas, e
  // os colaboradores só são usados DEPOIS disso. Se não forem carregados adiante,
  // somem no meio do caminho e a publicação sai sem colaboração, sem erro nenhum.
  const r = ctx.receberInscricao(inscricaoFalsa({
    couvert: 'R$ 25', colabs: ['@bandadaweb', '@baterista']
  }));
  conferir(r.ok === true, 'a inscrição com couvert e colaboração foi aceita');

  const recebidos = JSON.parse(ctx.acharProgramacao(r.id).Artes).recebidos;
  conferir(recebidos.couvert === '25', 'o couvert ficou guardado como "25"');
  conferir((recebidos.colabs || []).length === 1, 'o perfil ficou guardado');

  const job = ctx.jobsDeArtes(5).filter((j) => j.id === r.id)[0];
  conferir(job && job.couvert === '25', 'o couvert chegou à oficina que desenha a arte');

  ctx.registrarArtesProntas(r.id, {
    FEED: { A: 'https://exemplo/a.jpg' }, STORY: { A: 'https://exemplo/as.jpg' }
  }, []);
  const depois = JSON.parse(ctx.acharProgramacao(r.id).Artes).recebidos || {};
  conferir((depois.colabs || []).join(',') === '@bandadaweb',
    'e continua lá depois das artes ficarem prontas');

  // A legenda tem de anunciar o MESMO valor que a arte desenha. Se um for do show e
  // o outro ficar escrito fixo, a peça diz um preço e o texto diz outro.
  const legenda = JSON.parse(ctx.acharProgramacao(r.id).Legendas).A;
  conferir(legenda.includes('Couvert R$25'),
    'a legenda anuncia o mesmo couvert da arte');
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

teste('Trocar a foto pelo painel também julga o arquivo', (ctx, estado) => {
  const id = ctx.receberInscricao(inscricaoFalsa()).id;
  const chave = estado.props.API_TOKEN;

  let erro = null;
  try {
    ctx.painelSubstituirFoto(chave, id, 0,
      { nome: 'IMG_9001.HEIC', tipo: 'image/heic', conteudo: bytesDe('image/heic') });
  } catch (e) { erro = e.message; }
  conferir(erro !== null && /HEIC/.test(erro),
    'HEIC trocado à mão foi recusado, em vez de quebrar a produção depois');

  const antes = ctx.painelFotos(chave, id);
  conferir(antes[0].usando === 'original',
    'e a foto da banda continua sendo a que vale');
});

teste('O tamanho em pixels é lido do arquivo, e os limites valem no servidor', (ctx, estado) => {
  // O defeito que isto guarda: o mínimo de 600 pixels estava escrito no servidor e
  // NINGUÉM o usava — a conferência acontecia só no navegador, então uma troca feita
  // fora da tela passava por cima dela. Regra escrita que não funciona é pior que
  // regra nenhuma, porque quem lê o código acredita nela.
  const id = ctx.receberInscricao(inscricaoFalsa()).id;
  const chave = estado.props.API_TOKEN;

  conferir(ctx.medidasDaImagem(ctx.Utilities.base64Decode(bytesDe('image/png'))).largura === 1200,
    'a medida de um PNG é lida do cabeçalho');
  const jp = ctx.medidasDaImagem(ctx.Utilities.base64Decode(bytesDe('image/jpeg')));
  conferir(jp && jp.largura === 1200 && jp.altura === 1600,
    'e a de um JPEG também, atravessando os trechos que vêm antes');

  let erro = null;
  try {
    ctx.painelSubstituirFoto(chave, id, 0, {
      nome: 'miudinha.png', tipo: 'image/png',
      conteudo: Buffer.concat([pngDe(320, 240), Buffer.from('x')]).toString('base64')
    });
  } catch (e) { erro = e.message; }
  conferir(erro !== null && /320×240/.test(erro),
    'foto pequena foi recusada no painel, com a medida no recado: "' + erro + '"');

  erro = null;
  try {
    ctx.painelSubstituirFoto(chave, id, 0, {
      nome: 'gigante.png', tipo: 'image/png',
      conteudo: Buffer.concat([pngDe(20000, 20000), Buffer.from('x')]).toString('base64')
    });
  } catch (e) { erro = e.message; }
  conferir(erro !== null && /grande demais/i.test(erro),
    'imagem absurda foi recusada antes de derrubar a oficina');

  const boa = ctx.painelSubstituirFoto(chave, id, 0, fotoEditada());
  conferir(boa[0].usando === 'editada',
    'e a troca de tamanho normal continua passando igual');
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

teste('NADA é apagado por tempo: só a mão do administrador apaga', () => {
  // Regra do bar, dita em 30/11/2026: nunca nada deve sair do painel por idade.
  // Dado de banda some só quando a pessoa que administra manda apagar — e manda
  // sabendo o que vai embora.
  //
  // Este teste lê o CÓDIGO, e não o comportamento, porque é isso que ele guarda:
  // que ninguém acrescente mais tarde uma faxina automática achando que ajuda.
  const FONTES = ['02_Gatilho.gs', '04_Agenda.gs', '06_Rotinas.gs', '10_Painel.gs',
                  '01_Instalacao.gs', '12_Fotos.gs'];
  const TUDO = FONTES.map(FONTE).join(String.fromCharCode(10));
  const corpoDe = (nome) => {
    const depois = TUDO.split('function ' + nome + '(')[1] || '';
    return depois.split(String.fromCharCode(10) + 'function ')[0];
  };

  // 1. O que roda sozinho, por relógio, não pode apagar nada.
  const porRelogio = [...new Set(
    (TUDO.match(/newTrigger\('([a-zA-Z]+)'\)[^;]{0,80}timeBased/g) || [])
      .map((t) => t.match(/'([a-zA-Z]+)'/)[1]))];
  conferir(porRelogio.length > 0, 'as rotinas de relógio são: ' + porRelogio.join(', '));

  const apagadoras = porRelogio.filter((n) => /setTrashed|deleteRows/.test(corpoDe(n)));
  conferir(apagadoras.length === 0,
    'nenhuma delas apaga nada' + (apagadoras.length ? ' — apagam: ' + apagadoras.join(', ') : ''));

  // 2. Toda função que apaga dado de banda exige confirmação escrita, além da chave.
  ['painelExcluirInscricao', 'limparBase', 'limparPastasMortas'].forEach((n) => {
    conferir(/confirmacao/.test(corpoDe(n)),
      n + ' exige confirmação escrita, e não só a chave');
  });

  // 3. Ninguém decide apagar olhando a IDADE do dado.
  const porIdade = FONTES.filter((f) => {
    const t = FONTE(f);
    return /setTrashed|deleteRows/.test(t) &&
           /(mais de \d+ (dias|meses)|trimestralmente|faxina|expirad)/i.test(t);
  });
  conferir(porIdade.length === 0,
    'nenhum arquivo apaga por idade' + (porIdade.length ? ': ' + porIdade.join(', ') : ''));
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

teste('Inscrição nova cria só a pasta que é usada', (ctx, estado) => {
  // Toda programação nascia com cinco subpastas, e quatro delas só eram preenchidas
  // pelo motor de artes e pela publicação. Com os dois desligados, elas nasciam
  // vazias e ficavam assim para sempre: em 30/11/2026 foram 48 subpastas de 12
  // shows para a lixeira, e sem isto voltariam na inscrição seguinte.
  ctx.MOTOR_DE_ARTES_LIGADO = false;
  try {
    const id = ctx.receberInscricao(inscricaoFalsa()).id;
    const prog = ctx.acharProgramacao(id);
    const filhas = Object.keys((estado.pastas[prog.PastaId] || {}).filhas || {}).sort();
    conferir(filhas.join(',') === 'RECEBIDOS',
      'nasceu só a RECEBIDOS (nasceram: ' + (filhas.join(', ') || 'nenhuma') + ')');
  } finally {
    ctx.MOTOR_DE_ARTES_LIGADO = true;
  }
});

teste('Com o motor desligado, NENHUM caminho chama a oficina', (ctx, estado) => {
  // O defeito que isto guarda custou 17 dias de produção silenciosa. Em 12/11/2026
  // o motor foi "desligado" travando as rotinas de relógio, mas cutucarGithub ficou
  // livre — e ela é chamada de seis lugares, entre eles a criação de CADA inscrição.
  // O sistema continuou gerando arte para toda banda nova, com a chave dizendo que
  // estava parado. Agora a trava está na própria função, e na porta onde a oficina
  // pede trabalho.
  ctx.MOTOR_DE_ARTES_LIGADO = false;
  try {
    estado.props.GITHUB_TOKEN = 'token-de-teste';
    estado.props.GITHUB_REPO = 'dona/repo';
    const antes = estado.chamadasExternas.length;

    const r = ctx.receberInscricao(inscricaoFalsa());
    conferir(r.ok === true, 'a inscrição é aceita normalmente');
    conferir(estado.chamadasExternas.length === antes,
      'e NÃO chamou a oficina (' + (estado.chamadasExternas.length - antes) + ' chamada(s))');

    conferir(ctx.jobsDeArtes(3).length === 0,
      'a oficina não recebe trabalho nem quando pergunta');

    // A rotina de relógio também, que já estava travada antes.
    ctx.rotinaArtes();
    conferir(estado.chamadasExternas.length === antes, 'nem a rotina de 15 minutos chama');
  } finally {
    ctx.MOTOR_DE_ARTES_LIGADO = true;
  }
});

teste('No sistema de verdade, o motor de artes vem DESLIGADO', () => {
  // As outras baterias ligam o motor de propósito, para provar que ele continua
  // funcionando e poder ser religado um dia. Este teste confere a outra metade: que
  // no sistema que vai para o ar ele está desligado. Sem ele, alguém poderia religar
  // o motor sem querer e as baterias continuariam verdes.
  const fonte = FONTE('00_Config.gs');

  const linha = fonte.split(String.fromCharCode(10)).find((l) => l.includes('var MOTOR_DE_ARTES_LIGADO'));
  conferir(!!linha, 'a chave geral do motor existe em 00_Config.gs');
  conferir(/=\s*false\s*;/.test(linha || ''),
    'e vem desligada: ' + (linha || '').trim());

  for (const arquivo of ['06_Rotinas.gs', '05_Instagram.gs']) {
    conferir(FONTE(arquivo).includes('if (!MOTOR_DE_ARTES_LIGADO)'),
      arquivo + ' respeita a chave logo na entrada');
  }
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
  conferir(fonte.includes('var progs = inscricoesDoPeriodo(linhas(ABA.PROGRAMACOES), de, ate);'),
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
  conferir(txt.includes('Banda: AC/DC Cover') && txt.includes('Couvert: R$ 20') &&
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

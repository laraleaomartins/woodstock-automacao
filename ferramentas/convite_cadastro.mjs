/**
 * Gera o convite em PDF que vai para as bandas.
 *
 * É uma página A4 com a marca do bar, um botão clicável que abre o cadastro e as
 * instruções do que fazer. Serve para mandar no WhatsApp: a banda abre, toca no
 * botão e já está na página de inscrição.
 *
 * POR QUE UM GERADOR, E NÃO UM PDF DESENHADO À MÃO: o endereço do cadastro muda
 * toda vez que o sistema é republicado num endereço novo, e um PDF solto numa
 * pasta vira um convite que leva a lugar nenhum. Aqui o endereço entra por fora,
 * e refazer o arquivo é um comando.
 *
 * O link fica clicável de verdade no PDF — o navegador sem tela que imprime a
 * página guarda as âncoras como links. O endereço também aparece escrito, em
 * letra pequena, para quem receber isso impresso ou não conseguir tocar no botão.
 *
 * uso: node ferramentas/convite_cadastro.mjs "<endereço do cadastro>" [saida.pdf]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.join(AQUI, '..');

const LINK = process.argv[2];
const SAIDA = path.resolve(process.argv[3] || path.join(RAIZ, 'docs', 'Convite-Woodstock-cadastro.pdf'));

if (!LINK || !/^https:\/\//i.test(LINK)) {
  console.error('Falta o endereço do cadastro (começando com https://).');
  console.error('uso: node ferramentas/convite_cadastro.mjs "<endereço>" [saida.pdf]');
  process.exit(1);
}

/** Arquivo embutido no HTML, para o PDF não depender de nada de fora. */
const embutir = (relativo, tipo) =>
  'data:' + tipo + ';base64,' + fs.readFileSync(path.join(RAIZ, relativo)).toString('base64');

const LOGO = embutir('docs/marca/woodstock_vermelho.png', 'image/png');
const fonte = (nome, arquivo) =>
  `@font-face{font-family:'${nome}';src:url('${embutir('docs/marca/fontes/' + arquivo, 'font/woff2')}') format('woff2')}`;

// O endereço quebrado em pedaços que cabem na linha. Endereço de Apps Script não
// tem espaço nem hífen, e o navegador não sabe onde cortar: sem isto ele estoura
// a margem da folha ou encolhe a letra até ninguém conseguir copiar.
const linkQuebrado = LINK.replace(/([/?&=._-])/g, '$1<wbr>');

const PASSOS = [
  ['Toque no botão', 'Ele abre a página de cadastro no seu celular. Não precisa de conta ' +
    'em lugar nenhum nem instalar nada.'],
  ['Preencha os dados do show', 'Nome da banda, telefone, data, horário de subir ao palco, ' +
    'o @ do Instagram e o valor do couvert. Se o show for tributo ou se quiser o post ' +
    'como colaboração, é só marcar a caixinha.'],
  ['Mande as fotos', 'Até 4 fotos da banda, e a logo se tiver. Escolha foto com luz boa, ' +
    'em que as pessoas apareçam de frente. Print de tela e foto de foto não rendem arte boa.'],
  ['Confira antes de enviar', 'Aparece uma tela com tudo o que você preencheu e as fotos ' +
    'escolhidas. O que estiver escrito ali sai impresso na arte do mesmo jeito — olhe com ' +
    'calma o nome da banda, o @ e a data.']
];

const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><style>
${fonte('Anton', 'anton-latin-400-normal.woff2')}
${fonte('Bebas', 'bebas-neue-latin-400-normal.woff2')}
${fonte('Oswald', 'oswald-latin-500-normal.woff2')}
${fonte('OswaldB', 'oswald-latin-700-normal.woff2')}

  @page{size:208mm 297mm;margin:0}
  *{box-sizing:border-box;margin:0;padding:0}
  /* O CONTORNO DA FOLHA, e a razão de ele estar aqui em cima também.
     O nome do bar em marca d'água sangra 40mm para fora dos dois lados. A folha
     corta o que sobra, mas o DOCUMENTO continuava largo por baixo — e o navegador,
     na hora de imprimir, encolhe tudo para caber o documento inteiro. Resultado:
     um PDF com o desenho a 84%, encostado no canto, e uma faixa preta sobrando.
     Recortar também aqui é o que faz o papel ter a largura do desenho. */
  html{width:208mm;height:297mm;overflow:hidden}
  body{width:208mm;height:297mm;background:#0a0a0a;color:#fff;font-family:Oswald;
    position:relative;overflow:hidden;-webkit-print-color-adjust:exact;print-color-adjust:exact}

  /* O nome do bar em contorno, atrás de tudo: é a marca d'água das artes do kit,
     e é o que faz esta folha parecer do Woodstock e não de um formulário qualquer. */
  .fantasma{position:absolute;left:-40mm;right:-40mm;top:186mm;font-family:Anton;
    font-size:150px;line-height:.85;color:transparent;-webkit-text-stroke:2px rgba(255,255,255,.038);
    text-align:center;white-space:nowrap;letter-spacing:2px}

  .folha{position:relative;padding:0 15mm;height:100%;display:flex;flex-direction:column}
  .miolo{flex:1;display:flex;flex-direction:column;justify-content:center;
    padding:6mm 0;width:100%;max-width:170mm;margin:0 auto}

  .logo{width:70mm;display:block;margin:0 auto}
  .logo{width:68mm}

  .chamada{text-align:center;margin-top:5mm}
  .chamada .ola{font-family:Bebas;font-size:19px;letter-spacing:5px;color:#ffc300}
  .chamada h1{font-family:Anton;font-size:53px;line-height:.92;letter-spacing:.5px;
    text-transform:uppercase;margin-top:3mm}
  .chamada h1 em{font-style:normal;color:#d6121c}
  .chamada p{color:#c9c9c9;font-size:15px;line-height:1.5;margin:4mm auto 0;max-width:135mm}

  /* O BOTÃO. É o único elemento amarelo cheio da folha, e isso é de propósito:
     quem bater o olho tem de achar o que apertar antes de ler qualquer coisa. */
  .botao{display:block;margin:8mm auto 0;width:122mm;background:#ffc300;color:#1a1200;
    text-decoration:none;text-align:center;border-radius:11px;padding:6.5mm 4mm 5.5mm;
    box-shadow:7px 7px 0 #d6121c}
  .botao .b1{font-family:Anton;font-size:31px;line-height:1;text-transform:uppercase}
  .botao .b2{font-family:Bebas;font-size:15px;letter-spacing:3px;margin-top:2mm;color:#4a3600}

  /* O endereço escrito. Ficou legível de longe quando encurtou: antes era o
     endereço do sistema, com 124 letras embaralhadas, e só servia para copiar. */
  .endereco{text-align:center;color:#d8d8d8;font-size:15px;line-height:1.5;
    margin:4mm auto 0;max-width:150mm;word-break:break-all;font-family:OswaldB;font-weight:400}
  .endereco b{color:#9a9a9a;font-family:OswaldB;font-weight:400;display:block;
    font-size:9.5px;letter-spacing:1px;margin-bottom:1mm}

  .titulo{font-family:Bebas;font-size:21px;letter-spacing:5px;color:#fff;margin:7mm 0 4mm;
    display:flex;align-items:center;gap:5mm}
  .titulo::after{content:'';flex:1;height:2px;background:#d6121c}

  .passo{display:flex;gap:5mm;align-items:flex-start;margin-bottom:3.6mm}
  .passo .n{font-family:Anton;font-size:30px;line-height:.8;color:#d6121c;width:11mm;
    flex:none;text-align:right}
  .passo .q{font-family:OswaldB;font-weight:400;font-size:16px;line-height:1.15}
  .passo .d{color:#b9b9b9;font-size:13px;line-height:1.45;margin-top:1mm}

  /* A caixa das artes prontas. Separada e amarela porque é a única informação
     desta folha que a banda vai precisar DEPOIS de se inscrever. */
  .artes{margin-top:7mm;background:#241a00;border:2px solid #ffc300;border-radius:12px;
    padding:6mm 7mm;display:flex;gap:6mm;align-items:center}
  .artes .selo{flex:none;text-align:center;width:22mm}
  .artes .selo .haste{width:5mm;height:7mm;background:#ffc300;margin:0 auto}
  .artes .selo .ponta{width:0;height:0;margin:0 auto;border-left:7mm solid transparent;
    border-right:7mm solid transparent;border-top:7mm solid #ffc300}
  .artes .selo .chao{width:16mm;height:2mm;background:#ffc300;margin:2.5mm auto 0;border-radius:1mm}
  .artes .selo .rot{display:block;font-family:Bebas;font-size:13px;letter-spacing:3px;
    margin-top:2.5mm;color:#ffd96b}
  .artes h2{font-family:OswaldB;font-weight:400;font-size:17px;color:#ffd96b;line-height:1.2}
  .artes p{color:#e8d9a8;font-size:13px;line-height:1.5;margin-top:1.5mm}
  .artes b{color:#fff}

  .rodape{margin:0 -15mm;background:#d6121c;padding:4.5mm 15mm;display:flex;
    justify-content:space-between;align-items:center;font-family:Bebas;font-size:16px;
    letter-spacing:3px}
</style></head><body>

<div class="fantasma">WOODSTOCK</div>

<div class="folha">
 <div class="miolo">
  <img class="logo" src="${LOGO}" alt="Woodstock Rock Bar">

  <div class="chamada">
    <div class="ola">VOCÊ VAI TOCAR NO WOODSTOCK</div>
    <h1>Cadastre o<br><em>seu show</em></h1>
    <p>Mande os dados e as fotos da sua banda. É daí que sai a arte de divulgação
      do seu show — leva cinco minutos e é tudo pelo celular.</p>
  </div>

  <a class="botao" href="${LINK}">
    <div class="b1">Abrir o cadastro</div>
    <div class="b2">TOQUE AQUI</div>
  </a>

  <div class="endereco">
    <b>OU DIGITE ESTE ENDEREÇO NO NAVEGADOR</b>
    ${linkQuebrado}
  </div>

  <div class="titulo">COMO FUNCIONA</div>
  ${PASSOS.map(([q, d], i) => `
  <div class="passo">
    <div class="n">${i + 1}</div>
    <div>
      <div class="q">${q}</div>
      <div class="d">${d}</div>
    </div>
  </div>`).join('')}

  <div class="artes">
    <div class="selo">
      <div class="haste"></div><div class="ponta"></div><div class="chao"></div>
      <span class="rot">DRIVE</span>
    </div>
    <div>
      <h2>Onde ficam as artes prontas</h2>
      <p>Quando a arte do seu show ficar pronta, ela vai para uma <b>pasta do Drive</b>.
        O endereço dessa pasta está <b>na própria página de cadastro</b>, lá no alto, e
        aparece de novo em letra grande quando você termina de se inscrever.
        <b>Copie e salve esse link</b> — é por ele que você pega a arte.</p>
    </div>
  </div>

 </div>

  <div class="rodape">
    <span>WOODSTOCK ROCK BAR</span>
    <span>@WOODSTOCKROCKBAR</span>
  </div>
</div>
</body></html>`;

const navegador = await chromium.launch();
// A tela do navegador já nasce do tamanho da folha (208 x 297 mm em pontos de
// tela). Assim o que for medido depois é medido contra o papel, e não contra uma
// janela de tamanho qualquer.
const LARGURA = Math.round(208 * 96 / 25.4);
const ALTURA = Math.round(297 * 96 / 25.4);

const pagina = await navegador.newPage();
await pagina.setViewportSize({ width: LARGURA, height: ALTURA });
await pagina.setContent(html, { waitUntil: 'load' });
await pagina.evaluate(() => document.fonts.ready);
// A folha tem medida fixa e o que passar dela é cortado sem aviso — já aconteceu
// de o rodapé sumir assim. Então ela é medida antes de imprimir.
// Mede o MIOLO, e não a folha: a folha tem altura fixa e sempre "cabe" — o que
// passa dela some sem aviso. Foi assim que o rodapé sumiu uma vez.
const sobra = await pagina.evaluate(() => {
  const folha = document.querySelector('.folha');
  const miolo = document.querySelector('.miolo');
  const rodape = document.querySelector('.rodape');
  // Soltando o miolo da divisão do espaço por um instante, ele passa a ter a
  // altura natural do conteúdo, que é o que precisa ser comparado. Enquanto ele
  // divide o espaço da folha, qualquer conta dá zero: ele se encaixa sempre, e
  // o que sobra é cortado calado. Foi assim que o rodapé sumiu uma vez.
  const antes = { flex: miolo.style.flex, altura: miolo.style.height };
  miolo.style.flex = 'none';
  miolo.style.height = 'auto';
  const natural = miolo.scrollHeight;
  miolo.style.flex = antes.flex;
  miolo.style.height = antes.altura;
  return { folga: Math.round(folha.clientHeight - rodape.offsetHeight - natural),
    conteudo: Math.round(natural), espaco: Math.round(folha.clientHeight - rodape.offsetHeight) };
});

const medida = sobra.conteudo + 'px de conteúdo em ' + sobra.espaco + 'px de folha';
if (sobra.folga < 0) {
  console.error('ATENÇÃO: passa ' + (-sobra.folga) + 'px e vai ser cortado — ' + medida);
} else {
  console.log('cabe, com ' + sobra.folga + 'px de folga — ' + medida);
}

// preferCSSPageSize manda o navegador usar a medida do @page que está na folha.
//
// SEM ISSO O PDF SAI ERRADO, e de um jeito traiçoeiro: o desenho fica inteiro, mas
// encolhido a 84% e encostado no canto de cima à esquerda, com uma faixa preta
// sobrando embaixo e à direita. Passando a medida por fora E no @page, o navegador
// aplica a conta duas vezes. A imagem de prévia continuava perfeita, porque ela é
// uma foto da tela e não passa pela impressão — foi por isso que o defeito durou
// três versões sem ninguém ver.
// A segunda armadilha da impressão: se QUALQUER coisa escapar da largura da
// folha, o navegador encolhe o desenho inteiro para caber e encosta no canto. Foi
// o que a marca d'água fez durante três versões, e a prévia em imagem não
// mostrava, porque imagem é foto da tela e não passa pela impressora.
const larguraDoDesenho = await pagina.evaluate(() => document.documentElement.scrollWidth);
if (larguraDoDesenho > LARGURA) {
  console.error('ATENÇÃO: alguma coisa passa da largura da folha (' + larguraDoDesenho +
    'px contra ' + LARGURA + 'px). O PDF vai sair encolhido e encostado no canto.');
} else {
  console.log('nada passa da largura da folha');
}

await pagina.pdf({ path: SAIDA, preferCSSPageSize: true, printBackground: true });

// PREVIA=caminho.png grava a mesma folha como imagem. Serve para OLHAR o resultado
// sem abrir leitor de PDF — foi assim que o desenho desta página foi conferido.
if (process.env.PREVIA) {
  await pagina.screenshot({ path: process.env.PREVIA,
    clip: { x: 0, y: 0, width: LARGURA, height: ALTURA } });
  console.log('prévia em imagem: ' + process.env.PREVIA);
}

await navegador.close();

console.log('convite gerado: ' + SAIDA);

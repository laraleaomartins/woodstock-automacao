/**
 * Publica a página de inscrição no site do bar, fora do Google.
 *
 * POR QUE EXISTE: servida pelo Google, a página só abre direito para quem não
 * está logado em mais de uma conta Google. Com duas contas o Google reescreve o
 * endereço para apontar para uma delas e devolve "não foi possível abrir o
 * arquivo" — foi o que apareceu no celular do bar em 01/12/2026, vindo do botão
 * do convite. Uma banda que recebe isso desiste, e ninguém fica sabendo.
 *
 * Servida do site do bar não há conta nenhuma no meio: a página é de qualquer um,
 * o endereço é curto e cabe numa linha, e o convite em PDF aponta para ele. Se um
 * dia o endereço do sistema mudar, muda-se este arquivo e todo convite já enviado
 * continua valendo.
 *
 * A PÁGINA É A MESMA, letra por letra. Este programa só preenche os espaços que o
 * servidor preencheria e acrescenta um pedaço que vai buscar os ajustes atuais ao
 * abrir — assim trocar a pasta do Drive no painel continua mudando a página sem
 * ninguém publicar nada de novo.
 *
 * uso: node ferramentas/publicar_pagina.mjs "<endereço do sistema>"
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.join(AQUI, '..');

const ENDERECO = process.argv[2];
const SAIDA = path.join(RAIZ, 'docs', 'index.html');

if (!ENDERECO || !/^https:\/\//i.test(ENDERECO)) {
  console.error('Falta o endereço do sistema (o que termina em /exec).');
  process.exit(1);
}

// Os ajustes vêm do próprio sistema, pela porta pública — a mesma que a página
// vai usar depois, ao abrir. Assim o que é publicado já nasce certo.
const resposta = await fetch(ENDERECO + '?acao=pagina');
const cfg = await resposta.json();
if (!cfg.ok) {
  console.error('O sistema não respondeu os ajustes da página: ' + JSON.stringify(cfg));
  process.exit(1);
}

let html = fs.readFileSync(path.join(RAIZ, 'apps-script', 'Inscricao.html'), 'utf8');
html = html
  .replace('__PERFIL__', cfg.perfil)
  .replace('__LADO_MAXIMO__', String(cfg.ladoMaximo))
  .replace('__INFORMATIVO__', JSON.stringify(cfg.informativo))
  .replace('__LINK_ARTES__', JSON.stringify(cfg.linkArtes || ''))
  .replace('__COUVERT__', JSON.stringify(String(cfg.couvert || '')))
  .replace("'__ENDERECO__'", JSON.stringify(ENDERECO));

for (const sobra of ['__PERFIL__', '__LADO_MAXIMO__', '__INFORMATIVO__', '__LINK_ARTES__', '__COUVERT__', '__ENDERECO__']) {
  if (html.indexOf(sobra) >= 0) {
    console.error('Ficou um espaço por preencher na página: ' + sobra);
    process.exit(1);
  }
}

// O pedaço que busca os ajustes ao abrir. Sem ele, trocar a pasta do Drive no
// painel só valeria na página servida pelo Google, e a do site ficaria mentindo
// até alguém lembrar de publicar de novo.
const atualizar = `
<script>
// Os ajustes atuais, pedidos ao sistema ao abrir a página. Se não responder, fica
// valendo o que foi publicado — melhor uma pasta possivelmente antiga do que uma
// página que não abre.
(function(){
  try {
    fetch(ENDERECO + '?acao=pagina').then(function(r){ return r.json(); }).then(function(c){
      if (!c || !c.ok) return;
      if (c.perfil) PERFIL = c.perfil;
      if (c.couvert){
        COUVERT = c.couvert;
        document.getElementById('couvertValor').textContent = COUVERT;
      }
      if (c.informativo) document.getElementById('informativo').textContent = c.informativo;
      LINK_ARTES = c.linkArtes || '';
      var caixa = document.getElementById('linkArtesTopo');
      var url = document.getElementById('urlArtesTopo');
      if (LINK_ARTES){
        url.href = LINK_ARTES;
        url.textContent = LINK_ARTES;
        caixa.classList.remove('oculto');
      } else {
        caixa.classList.add('oculto');
      }
    }).catch(function(){});
  } catch (e) {}
})();
</script>
`;

html = html.replace('</body>', atualizar + '</body>');

fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
fs.writeFileSync(SAIDA, html);
console.log('página publicada em ' + SAIDA);
console.log('endereço do sistema embutido: ' + ENDERECO.replace(/AKfycb[\w-]+/, '…'));
console.log('pasta das artes no momento da publicação: ' + (cfg.linkArtes || '(nenhuma)'));

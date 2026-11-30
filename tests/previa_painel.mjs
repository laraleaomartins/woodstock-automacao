/**
 * Abre o painel no navegador, sem a conta Google, apoiado no simulador.
 *
 * Serve o Painel.html de verdade e troca o google.script.run por uma ponte que chama
 * as funções do cérebro aqui dentro. Serve para ver e clicar o painel depois de mexer
 * nele, antes de publicar. Os dados são de mentira e somem quando o servidor para.
 *
 * uso: node tests/previa_painel.mjs [porta]   →   http://127.0.0.1:8790
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarAmbiente } from './ambiente_falso.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const PORTA = Number(process.argv[2] || 8790);
const CHAVE = 'chave-de-teste';

const { contexto: ctx } = criarAmbiente();

const daquiA = (dias) => {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const inscrever = (id, banda, tel, ig, dias, hora, recebidos) =>
  ctx.aba('PROGRAMACOES').appendRow([
    id, new Date(Date.now() - dias * 3600e3), banda, tel, ig, daquiA(dias), hora,
    'SEXTA-FEIRA', 'pasta-' + id, 'AGUARDANDO_APROVACAO', 'APROVACAO',
    JSON.stringify({ recebidos }), '', '', '', 'resp-' + id, new Date()
  ]);
inscrever('01DEZ_os-vigaristas', 'Os Vigaristas', '(62) 99999-1234', '@osvigaristas', 9, '21:00',
  { fotos: [{ id: 'f1', nome: 'palco.jpg' }], logo: { id: 'l1', nome: 'logo.png' },
    couvert: '20', tributo: 'Raul Seixas', colabs: ['@casadorock'] });
inscrever('05DEZ_trio-sem-nome', 'Trio Sem Nome', '', '@triosemnome', 14, '20:00',
  { fotos: [{ id: 'f2', nome: 'trio.jpg' }], couvert: '', tributo: '', colabs: [] });

const ponte = `<script>
var google = { script: { run: (function(){
  function nova(ok, falha){
    return new Proxy({}, { get: function(_, nome){
      if (nome === 'withSuccessHandler') return function(f){ return nova(f, falha); };
      if (nome === 'withFailureHandler') return function(f){ return nova(ok, f); };
      return function(){
        var args = Array.prototype.slice.call(arguments);
        fetch('/chamar', { method: 'POST', body: JSON.stringify({ fn: nome, args: args }) })
          .then(function(r){ return r.json(); })
          .then(function(r){ if (r.erro) { if (falha) falha(new Error(r.erro)); }
                             else if (ok) ok(r.valor); });
      };
    }});
  }
  return nova(null, null);
})() } };
</script>`;

const servidor = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/chamar') {
    let corpo = '';
    req.on('data', (c) => { corpo += c; });
    req.on('end', () => {
      let saida;
      try {
        const { fn, args } = JSON.parse(corpo);
        if (!/^painel[A-Z]/.test(fn) || typeof ctx[fn] !== 'function') throw new Error('Função desconhecida: ' + fn);
        saida = { valor: ctx[fn](...args) };
      } catch (e) { saida = { erro: e.message }; }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(saida));
    });
    return;
  }
  const html = fs.readFileSync(path.join(AQUI, '..', 'apps-script', 'Painel.html'), 'utf8')
    .replace('__CHAVE__', CHAVE)
    .replace('<head>', '<head><meta name="viewport" content="width=device-width,initial-scale=1">' + ponte);
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});

servidor.listen(PORTA, '127.0.0.1', () => {
  console.log('prévia do painel em http://127.0.0.1:' + PORTA);
});

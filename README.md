# Automação Woodstock Rock Bar

**Painel de coleta das bandas.** A banda preenche a ficha e manda as fotos; o sistema guarda,
avisa por e-mail, mostra tudo num painel e entrega em `.zip` e em relatório PDF. As artes são
feitas fora do sistema.

Até 30/11/2026 ele também gerava as 6 artes e publicava no Instagram sozinho. Esse motor
continua **inteiro no código, desligado** — ver [O motor desligado](docs/ARQUITETURA.md#o-motor-desligado).

## Situação de cada parte

| Parte | Situação |
|---|---|
| Tela de inscrição das bandas | **no ar** — feita aqui dentro, sem exigir conta Google da banda |
| Conferência antes de enviar (dados, fotos e logo) | **no ar** |
| Painel: ficha, correção, fotos, download | **no ar** |
| Entrega em `.zip` (uma pasta por @ da banda) | **no ar** |
| Relatórios em PDF (semana, mês, trimestre e intervalo escolhido) | **no ar** |
| Limpeza manual do Drive e da base | **no ar** — três palavras de confirmação, nada por tempo |
| Testes | **285 verificações** do cérebro, 74 do preparo de imagens, 7 da oficina |
| Geração das artes e publicação no Instagram | **desligada** em 30/11/2026, por duas travas; código preservado |

## Como está organizado

```
kit-original/     o ZIP recebido, intacto, com o ZIP original junto
gerador/          o gerador do kit — DESATIVADO, preservado
apps-script/      o sistema: roda nos servidores do Google
worker/           a oficina de imagens — DESATIVADA, preservada
tests/            simulador do ambiente Google e os testes
docs/             ARQUITETURA.md (as peças e o porquê), OPERACAO.md (o dia a dia),
                  INSTALACAO.md, IMAGENS.md e ENTREGA-FOTOS-E-RELATORIOS.md (histórico)
```

## Rodar os testes

```bash
node tests/testar_cerebro.mjs    # o sistema, contra um simulador do ambiente Google
python tests/testar_imagens.py   # o preparo das fotos e da logo (motor desligado)
```

## A única mudança feita no kit

O gerador montava o endereço das fontes de um jeito que só funciona em Mac e Linux. No Windows
as peças saíam com a fonte errada e o selo de couvert cortado. Corrigido em `gerador/render3.js`
e `gerador/lockup.js`; o desenho não foi tocado. A cópia intacta está em `kit-original/`.

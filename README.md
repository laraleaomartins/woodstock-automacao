# Automação Woodstock Rock Bar

**Painel de coleta das bandas.** A banda preenche a ficha e manda as fotos; o sistema guarda,
avisa por e-mail, mostra tudo num painel e entrega em `.zip` e em relatório PDF. As artes são
feitas fora do sistema.

Até 30/11/2026 ele também gerava as 6 artes e publicava no Instagram sozinho. Em 01/12/2026 esse
motor **foi apagado do código** — fica no histórico do repositório, e o porquê está em
[ARQUITETURA.md](docs/ARQUITETURA.md).

## Situação de cada parte

| Parte | Situação |
|---|---|
| Tela de inscrição das bandas | **no ar**, em `laraleaomartins.github.io/woodstock-automacao` — fora do Google, sem exigir conta de ninguém |
| Conferência antes de enviar (dados, fotos e logo) | **no ar** |
| Painel: ficha, correção, fotos, download | **no ar** |
| Entrega em `.zip` (uma pasta por @ da banda) | **no ar** |
| Relatórios em PDF (semana, mês, trimestre e intervalo escolhido) | **no ar** |
| Limpeza manual do Drive e da base | **no ar** — três palavras de confirmação, nada por tempo |
| Testes | **166 verificações**, todas do painel e da página |
| Geração das artes e publicação no Instagram | **apagada** em 01/12/2026; recuperável pelo histórico |

## Como está organizado

```
kit-original/     o ZIP recebido, intacto (material de marca, não é código)
apps-script/      o sistema inteiro: roda nos servidores do Google
ferramentas/      o gerador do convite em PDF para as bandas
tests/            simulador do ambiente Google e os testes
docs/             ARQUITETURA.md (as peças e o porquê), OPERACAO.md (o dia a dia),
                  INSTALACAO.md, IMAGENS.md e ENTREGA-FOTOS-E-RELATORIOS.md (histórico)
```

## Rodar os testes

```bash
node tests/testar_cerebro.mjs    # o sistema, contra um simulador do ambiente Google
node tests/fotografia.mjs x.json # grava o comportamento, para comparar depois de mexer
```

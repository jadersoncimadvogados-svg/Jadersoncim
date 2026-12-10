# transacao-rfb — pacote de transação tributária individual (Receita Federal)

Prepara tudo o que é necessário para **protocolar** a transação individual (ou simplificada) no contencioso administrativo
e **barra** a liberação se houver bloqueio. Base: documento "Transação tributária individual na Receita Federal — base para o programa" (10/12/2026).

> **O programa NÃO protocola.** Não existe integração pública com e-CAC/Regularize; o protocolo é manual (gov.br prata/ouro do cliente
> ou procuração eletrônica). O programa gera o dossiê, a ordem dos arquivos e o roteiro. Não automatiza login gov.br de terceiros.

## Uso

```bash
pip install python-docx openpyxl          # único requisito além da stdlib
python -m transacao_rfb exemplo            # cria caso.json (dados FICTÍCIOS)
python -m transacao_rfb triar caso.json    # só elegibilidade, com artigo de cada regra
python -m transacao_rfb capag-p caso.json  # Capag-p pelas fórmulas publicadas
python -m transacao_rfb conferir --por "Dr. Fulano"   # após conferir parâmetros nas normas
python -m transacao_rfb gerar caso.json --pdf         # gera o pacote (--pdf exige LibreOffice)
python -m pytest tests                     # 45 testes das regras
```

Código de saída de `gerar`: 0 = pronto para protocolo manual; 2 = não pronto (pendências listadas).

## Versão para Chrome

`transacao_rfb.html` é um arquivo único (offline, sem instalar nada): dê duplo clique e abra no Chrome. Mesmas regras e mesmos números do Python (conferido no exemplo). Gera triagem, cenários, fluxo com gráfico, agenda .ics, checklist e proposta/declarações para imprimir em PDF. Os dados ficam só no navegador. Para regenerar após mudar parâmetros: `python transacao-rfb/web/build.py`.

## Saída (`saida/<caso_id>/`)

| Pasta | Conteúdo |
|---|---|
| `00_LEIA-ME_PROTOCOLO.md` | status, pendências, alertas, passo a passo manual, datas críticas |
| `01_PARA_PROTOCOLO/` | proposta (art. 32 ou 36), declarações (art. 32, VI–VIII), anexo xlsx: débitos, plano de pagamento, uso de PF/BCN, fluxo de caixa projetado |
| `02_CONTINGENTES/` | revisão da Capag (30 dias), recurso contra indeferimento (10 dias), desistências (só após o termo) |
| `03_INTERNO/` | parecer de elegibilidade, simulação com cenários e litígio, agenda dupla (.ics) — **não anexar** |

## Gate "pronto para protocolar"

Só libera se: nenhum bloqueio de elegibilidade; parâmetros conferidos por humano nos últimos 7 dias; nenhum `[PREENCHER]` nas peças; checklist
obrigatório completo. Fluxo inviável, classe A/B, litígio mais barato, edital não verificado e Selic são **alertas**, não bloqueios: a decisão é do advogado.

## Parâmetros

Todas as regras numéricas (faixas, tetos, prazos, alíquotas, pesos da Capag, Selic projetada) estão em `dados/parametros_*.json` com data de vigência.
Mudou a norma? Crie novo arquivo com `vigencia_inicio`; o programa usa o vigente na data prevista do protocolo.

## Premissas que NÃO vêm da norma (revise)

- Desconto simulado = aproxima o total da Capag, limitado por teto, acréscimos e classe C/D. É hipótese, não regra.
- Entrada incide sobre o saldo em dinheiro e é paga no 1º mês; percentual é negociado.
- Depósito é imputado primeiro nos acréscimos (conservador). Alternativa: `proposta.imputacao_deposito = "principal_primeiro"`.
- Selic mensal projetada constante (1%/mês no arquivo de parâmetros — **atualize**). Parcela k = base × (1 + Selic acumulada até k−1) + 1% da base.
- Prazos contados em dias corridos, prorrogados para dia útil, sem calendário de feriados. Confira a contagem.
- Prazo de 60 meses se QUALQUER débito for previdenciário (conservador).
- Capag-e "hipótese" do fluxo = soma do FCO positivo dos 60 meses de pagamento; não substitui o laudo.

## Não verificado (herdado do documento-base)

Prazo e percentuais do Edital RFB 9/2026; texto da Portaria RFB 248/2022; alíquotas de PF/BCN para instituições financeiras; pontos de corte das classes A–D;
tratamento do Simples Nacional no contencioso. Os parâmetros foram transcritos do documento, não conferidos aqui nas fontes oficiais.

## LGPD

`caso.json` e `saida/` contêm dados fiscais e pessoais. Estão no `.gitignore`; não versione dados reais de clientes.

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

## Importar documentos e gerar a transação (HTML, aba "Importar e gerar")

Abra `transacao_rfb.html` no Chrome, arraste os documentos do cliente (ou escolha a pasta) e o programa:

- lê `.docx`, `.xlsx`, **`.pdf`**, `.csv` e `.txt` no próprio navegador (nada sai da máquina; leitor de PDF pdf.js embutido, offline). PDF **digitalizado** (imagem) não é lido — não há OCR offline —, só listado; imagens e arquivos > 30 MB também só são listados;
- **só importa e lista**: a transação é gerada quando você clica em **"Gerar a transação a partir dos documentos importados"** (o botão fica desabilitado enquanto não houver arquivo legível);
- identifica cada documento (relação das inscrições, requerimento, situação econômica, certificação, fluxo etc.);
- extrai as inscrições, os saldos de PF/BCN e as premissas do fluxo da massa;
- calcula desconto, uso de PF/BCN, saldo em dinheiro, divisão previdenciário (60x) / demais (120x) e o fluxo mensal da massa (com e sem correção pela Selic);
- **confere os números contra os próprios documentos** (soma das inscrições × quadro-resumo, execuções fiscais × documento de processos, relação de credores × proposta, requerimento × situação econômica × planilha do fluxo);
- lista pendências (campos `[entre colchetes]` ainda abertos, documentos não importados, fonte do aporte, composição oficial das inscrições);
- exporta memória de cálculo e parecer (Word), CSVs, JSON do caso e um pacote `.zip`.

Para tirar a estimativa do principal, importe a composição das inscrições (CSV, XLSX ou PDF com *inscrição, principal, multa, juros, encargo*; no PDF só são aceitas linhas cuja soma das quatro parcelas fecha com o valor da inscrição, e a ordem das colunas é assumida).

PDF: a extração depende de o arquivo ter texto selecionável. Com as planilhas em PDF, importe também o `.xlsx` do fluxo, pois as premissas vêm dele. Biblioteca pdf.js (Apache-2.0) em `web/vendor/`.

**Situação da empresa.** A aba serve para três casos, escolhidos no seletor "Situação da empresa" (o programa sugere pelo texto dos documentos; confirme):

- **Massa falida**: irrecuperável, qualquer valor; fluxo da massa (venda de bens, administrador judicial, extraconcursais) como na planilha 06.
- **Em recuperação judicial**: irrecuperável, qualquer valor; fluxo de caixa operacional da empresa contra as parcelas.
- **Empresa ativa (sem RJ nem falência)**: desconto só nas classes C e D da Capag (informe a classe do Regularize), teto e prazos pelo tipo de contribuinte (ME/EPP/PF etc.); classe A/B = sem desconto, até 60 meses; confere a faixa de valor da proposta individual.

Em RJ e empresa ativa o fluxo operacional é **calculado da DRE e do balancete** importados (PDF com texto, .docx ou .xlsx): receita mensal (receita bruta ÷ meses do período), deduções, custo das mercadorias, despesas operacionais, caixa e dívidas (empréstimos e parcelamentos) que continuam fora da transação. O programa usa a DRE de data mais recente e mostra de onde veio cada número; o cronograma das dívidas é uma estimativa. Revise antes de gerar.

**Débitos.** Se a relação não vier como tabela de inscrições, o programa tenta ler uma tabela com principal/multa/juros; se não houver, cole as linhas no campo "Cole a relação aqui" (`número; tributo; principal; multa; juros; encargos`). **Órgão:** escolha Receita Federal (processos em contencioso administrativo; aplica também a triagem da RFB: faixa de valor, DTE, regularidade, contumácia) ou PGFN (inscrições). As faixas de valor e os tetos vêm da tabela de parâmetros, não conferida com o texto vigente da norma.

Limites: esta aba aplica as regras de PGFN (dívida ativa); as abas Resumo, Triagem, Proposta e Declarações continuam sendo do fluxo da Receita Federal (aba "Caso (RFB, JSON)"). O programa não protocola.

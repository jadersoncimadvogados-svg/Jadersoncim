# Jadersoncim — apoio à revisão de CAPAG (PGFN)

Triagem para o pedido de revisão da capacidade de pagamento (Portaria PGFN nº 6.757/2022, arts. 30 e 33).

```bash
python3 -m capag relatorio exemplos/caso_pj.json --pasta ./documentos -o relatorio.md
# várias empresas/pessoas de uma vez (JSON com lista, ou pasta com um JSON por caso; --docs = pasta com subpasta por id)
python3 -m capag carteira exemplos/carteira.json -o saida --docs ./documentos
python3 -m capag relatorio exemplos/caso_pj.json --html -o relatorio.html   # abre direto no Chrome
python3 -m capag checklist ./documentos --tipo pj
python3 -m unittest discover -s tests
```

O que faz: calcula a Capag-P (5 grupos), mostra a contribuição de cada variável, simula a Capag-E, alerta quando a revisão pode **piorar** o rating, confere a pasta de documentos e o prazo de 30 dias.
O que NÃO faz: não acessa REGULARIZE/Receita, não lê PDFs (casa por nome de arquivo), não divide A de B (a Portaria não define essa fronteira). Ver [FONTES_LEGAIS.md](FONTES_LEGAIS.md) (o que foi lido no texto da Portaria e o que continua em aberto).

## Painel no Chrome (`app/capag_app.html`)

Arquivo único: baixe e abra no Chrome (duplo clique). Roda 100% local — nenhum PDF sai do computador.

1. **Caso**: dados do contribuinte, representante, contador, advogado, avaliador, data da ciência.
2. **Documentos**: arraste os PDFs. O relatório de dívida ativa do REGULARIZE é lido sozinho (com conferência da soma); os demais são encaixados no checklist.
3. **Análise**: Capag-P, Capag-E (simulação), coerência do balancete, art. 25, alertas e recomendação (pedir / não pedir).
4. **Assinaturas**: minuta do pedido, declarações exigidas, termo de referência do laudo (NBR 14.653) e mapa de quem assina o quê.
5. **Dossiê**: ZIP na ordem de protocolo (arquivos intactos, assinaturas preservadas) ou PDF único com índice e folhas.

Impressões (parecer, minutas, declarações) seguem a formatação da skill `pecas-juridicas` (A4, Segoe UI 12, recuos, faixas bege, folha timbrada do escritório em todas as páginas).

Limites: não faz OCR; não gera o laudo (peça do avaliador), nem o balanço/DRE (contador); não acessa o REGULARIZE/gov.br; Capag-E é simulação. Recompilar: `NODE_MODULES=<pasta> python3 app/build.py` (pdfjs-dist 3.11.174 e pdf-lib). Teste do núcleo JS: `node tests/app_core.test.js`.

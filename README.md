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

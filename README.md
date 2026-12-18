# Jadersoncim — apoio à revisão de CAPAG (PGFN)

Triagem para o pedido de revisão da capacidade de pagamento (Portaria PGFN nº 6.757/2022, arts. 30 e 33).

```bash
python3 -m capag relatorio exemplos/caso_pj.json --pasta ./documentos -o relatorio.md
# várias empresas/pessoas de uma vez (JSON com lista, ou pasta com um JSON por caso; --docs = pasta com subpasta por id)
python3 -m capag carteira exemplos/carteira.json -o saida --docs ./documentos
python3 -m capag checklist ./documentos --tipo pj
python3 -m unittest discover -s tests
```

O que faz: calcula a Capag-P (5 grupos), mostra a contribuição de cada variável, simula a Capag-E, alerta quando a revisão pode **piorar** o rating, confere a pasta de documentos e o prazo de 30 dias.
O que NÃO faz: não acessa REGULARIZE/Receita, não lê PDFs (casa por nome de arquivo), não separa C de D. Ver [FONTES_LEGAIS.md](FONTES_LEGAIS.md).

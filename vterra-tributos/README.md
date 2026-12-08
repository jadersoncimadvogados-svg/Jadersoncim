# Vterra — Acompanhamento Tributário (Lucro Real)

Arquivo único (`index.html`), sem instalação e sem servidor: basta abrir no navegador.
Os dados ficam apenas no `localStorage` do navegador. Faça backup em Configurações.

Módulos: Painel, Lançamentos, Balanço, DRE, Fluxo de caixa (DFC indireto), Apuração fiscal
(IRPJ/CSLL, PIS/COFINS, JCP, teste Real × Presumido), Economia tributária, Reforma tributária
(simulador 2026–2033 e checklist), Obrigações e Configurações.

Parâmetros marcados como "confirmar" (TJLP, presunção, alíquotas de referência CBS/IBS) devem ser
validados antes de qualquer decisão. Os dados de exemplo são fictícios.

## Aba "Trimestre e comparativos"
Fechamento do trimestre (DRE, tributos, carga, apuração de IRPJ/CSLL, conferência com a contabilidade, balanço), acompanhamento gerencial do trimestre em curso, comparativo mensal, planejado × realizado e leitura crítica.
Os **dados reais do cliente não ficam neste repositório**: importe o backup `dados-vterra-2026.json` em Configurações → "Restaurar backup…".

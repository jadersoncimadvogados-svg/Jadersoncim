# AFAJTI – Diretoria (app de celular, somente leitura)

PWA estático: abre no navegador do celular e pode ser instalado na tela inicial.
Mostra caixa total e por conta, receitas × despesas por mês, DRE por categoria,
balanço, inadimplência, eventos e pontos de atenção.

## Como a diretoria recebe os dados
1. O tesoureiro exporta o backup dos módulos (Mensalidades, Sede, Eventos) no sistema.
2. Abre o app, em **Ajustes → Carregar arquivo**, e seleciona os backups. O app guarda
   **apenas o campo `resumo`** (totais por categoria); nomes de sócios e lançamentos são descartados.
3. Em **Ajustes → Compartilhar dados**, gera o `dados-afajti.json` (só agregados) e envia
   por WhatsApp aos diretores, que usam **Carregar arquivo**.

Opcional: se um `dados.json` (mesmo formato) for publicado ao lado do `index.html`,
o app o busca sozinho ao abrir. **Só faça isso em hospedagem com senha/acesso restrito.**

## Instalar
Android/Chrome: menu ⋮ → Instalar app. iPhone/Safari: Compartilhar → Adicionar à Tela de Início.
Requer HTTPS (ou localhost) para instalar e funcionar offline.

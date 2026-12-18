"""Classificação A/B/C/D para transação.

Fontes oficiais (gov.br/PGFN, FAQ 'Sobre a capacidade de pagamento' e FAQ 'Transação tributária', lidos em 18/12/2026):
- Classificação = Capag comparada à soma das dívidas PGFN + RFB DEFINITIVAMENTE constituídas; contencioso administrativo fiscal NÃO entra.
- A/B: devedor consegue pagar (até 60 meses, sem desconto). C/D: Capag insuficiente para liquidar o passivo -> desconto/prazo.
- Também são irrecuperáveis (independem da Capag): inscritos há > 15 anos sem garantia/suspensão; suspensos por decisão judicial
  há > 10 anos; devedor com falência decretada, RJ/recuperação extrajudicial, liquidação judicial (+ casos do art. 25).

Texto primário lido (PDFs enviados pelo usuário):
- Lei 13.988/2020, art. 11 §5º: são irrecuperáveis/difícil recuperação os créditos de empresas em recuperação judicial, liquidação judicial,
  liquidação extrajudicial ou falência. Art. 14, parágrafo único: os CRITÉRIOS de recuperabilidade são disciplinados por ato do PGFN (ou seja,
  os limiares A/B/C/D NÃO estão na lei — estão na Portaria 6.757, art. 24, ainda não lida).
- Port. PGFN 1.457/2024, art. 25 §§1º-3º: situações devem constar no CNPJ/CPF até a data da proposta; não se presume irrecuperabilidade só por
  baixa por liquidação voluntária; recuperação extrajudicial exige processo na fase do art. 164 da Lei 11.101 ou sentença homologatória há < 2 anos.

NÃO verificado em fonte primária: limiar numérico A (>= 2x) e B (>= 1x) — vem de artigo do Conjur (2023); a divisão exata C x D
(a PGFN usa 'difícil recuperação' e 'irrecuperável' de forma não uniforme nas páginas). Conferir arts. 24 e 25 da Portaria.
"""
IRRECUPERAVEL = {
    "inscrito_mais_15_anos_sem_garantia": "inscrito há mais de 15 anos, sem garantia/suspensão",
    "suspenso_judicial_mais_10_anos": "exigibilidade suspensa por decisão judicial há mais de 10 anos",
    "falencia": "devedor com falência decretada",
    "recuperacao_judicial_extrajudicial": "devedor em recuperação judicial ou extrajudicial (extrajudicial: prova conforme art. 25 §3º, Port. 1.457/2024)",
    "liquidacao_judicial": "devedor em liquidação judicial",
    "liquidacao_extrajudicial": "devedor em liquidação extrajudicial (Lei 13.988/2020, art. 11 §5º)",
}

def divida_para_classificacao(caso: dict) -> float:
    if "divida_pgfn" in caso or "divida_rfb_definitiva" in caso:
        return float(caso.get("divida_pgfn", 0)) + float(caso.get("divida_rfb_definitiva", 0))  # contencioso fica de fora
    return float(caso.get("divida_consolidada", 0))

def classificar(capag: float, divida: float, irrecuperavel: list | None = None) -> dict:
    if divida <= 0:
        return dict(rating="n/d", obs="Informe a dívida (PGFN + RFB definitiva).")
    r = capag / divida
    motivos = [IRRECUPERAVEL.get(m, m) for m in (irrecuperavel or [])]
    if r >= 2: base = ("A", "Sem desconto; negocia-se só prazo/entrada.")
    elif r >= 1: base = ("B", "Sem desconto.")
    else: base = ("C", "Capag < dívida: há espaço para desconto/prazo maior.")
    if motivos:
        return dict(rating="D*", razao=r, obs="Possível enquadramento como irrecuperável (art. 24/25 — conferir): " + "; ".join(motivos))
    return dict(rating=base[0], razao=r, obs=base[1] + (" Distinção C x D a conferir no art. 24." if base[0] == "C" else ""))

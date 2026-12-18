"""Classificação A/B/C/D para transação.

Fontes oficiais (gov.br/PGFN, FAQ 'Sobre a capacidade de pagamento' e FAQ 'Transação tributária', lidos em 18/12/2026):
- Classificação = Capag comparada à soma das dívidas PGFN + RFB DEFINITIVAMENTE constituídas; contencioso administrativo fiscal NÃO entra.
- A/B: devedor consegue pagar (até 60 meses, sem desconto). C/D: Capag insuficiente para liquidar o passivo -> desconto/prazo.
- Também são irrecuperáveis (independem da Capag): inscritos há > 15 anos sem garantia/suspensão; suspensos por decisão judicial
  há > 10 anos; devedor com falência decretada, RJ/recuperação extrajudicial, liquidação judicial (+ casos do art. 25).

NÃO verificado em fonte primária: limiar numérico A (>= 2x) e B (>= 1x) — vem de artigo do Conjur (2023); a divisão exata C x D
(a PGFN usa 'difícil recuperação' e 'irrecuperável' de forma não uniforme nas páginas). Conferir arts. 24 e 25 da Portaria.
"""
IRRECUPERAVEL = {
    "inscrito_mais_15_anos_sem_garantia": "inscrito há mais de 15 anos, sem garantia/suspensão",
    "suspenso_judicial_mais_10_anos": "exigibilidade suspensa por decisão judicial há mais de 10 anos",
    "falencia": "devedor com falência decretada",
    "recuperacao_judicial_extrajudicial": "devedor em recuperação judicial ou extrajudicial",
    "liquidacao_judicial": "devedor em liquidação judicial",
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

"""Classificação A/B/C/D — conforme texto primário da Portaria PGFN 6.757/2022 (visão vigente, alterada até a Port. 2.093/2026), lida em 18/12/2026.

Art. 21: a capacidade de pagamento estima se o devedor consegue pagar TODOS os débitos em 5 anos, sem descontos.
Art. 24: A = alta perspectiva de recuperação; B = média; C = difícil recuperação; D = irrecuperáveis. (SEM limiar numérico na Portaria.)
Art. 25: são irrecuperáveis (tipo D) os créditos: (I) inscritos há > 15 anos sem garantia/suspensão; (II) suspensos por decisão judicial há > 10 anos
  (CTN 151 IV/V); (III) de devedor falido, em recuperação judicial/extrajudicial, liquidação judicial, intervenção ou liquidação extrajudicial;
  (IV) de PJ com situação cadastral baixada/inapta/suspensa nos casos listados; (V) de PF com indicativo de óbito; (VI) execução fiscal arquivada (art. 40 LEF) há > 3 anos.
  §1º (Port. 1.457/2024): III, IV e V devem constar do CNPJ/CPF na Receita até a data da proposta; §2º: baixa por liquidação voluntária, sozinha, não presume irrecuperabilidade;
  §3º: recuperação extrajudicial exige processo na fase do art. 164 da Lei 11.101 ou sentença homologatória há < 2 anos.

LIMITES DESTE MÓDULO (honestos):
- A fronteira A x B NÃO está na Portaria. O programa só diz "A/B" (Capag >= dívida). O "2x/1x" que circula em artigos NÃO está na norma — não use em peça.
- A classificação é por CRÉDITO (art. 24/25); aqui é feita por devedor. Os critérios I, II e VI dependem de cada inscrição.
- A fronteira C x A/B usada aqui (Capag < dívida) decorre do art. 21 §1º (capacidade insuficiente para pagamento integral); a PGFN calcula no REGULARIZE.
"""
IRRECUPERAVEL = {
    "inscrito_mais_15_anos_sem_garantia": "inscrito há mais de 15 anos, sem garantia/suspensão (art. 25, I)",
    "suspenso_judicial_mais_10_anos": "exigibilidade suspensa por decisão judicial há mais de 10 anos (art. 25, II)",
    "falencia": "devedor falido (art. 25, III, a)",
    "recuperacao_judicial_extrajudicial": "devedor em recuperação judicial ou extrajudicial (art. 25, III, b; extrajudicial: prova conforme §3º)",
    "liquidacao_judicial": "devedor em liquidação judicial (art. 25, III, c)",
    "liquidacao_extrajudicial": "devedor em intervenção ou liquidação extrajudicial (art. 25, III, d)",
    "cnpj_baixado_ou_inapto": "PJ com situação cadastral no CNPJ listada no art. 25, IV (baixa por inaptidão/inexistência de fato/omissão contumaz, inapta etc.)",
    "pf_obito": "pessoa física com indicativo de óbito (art. 25, V)",
    "execucao_arquivada_art40_mais_3_anos": "execução fiscal arquivada (art. 40 LEF) há mais de 3 anos (art. 25, VI)",
}
# situações que dependem de registro na Receita até a data da proposta (art. 25 §1º)
EXIGEM_REGISTRO_RFB = {"falencia", "recuperacao_judicial_extrajudicial", "liquidacao_judicial", "liquidacao_extrajudicial", "cnpj_baixado_ou_inapto", "pf_obito"}

def divida_para_classificacao(caso: dict) -> float:
    # FAQ PGFN: soma PGFN + RFB definitivamente constituída; contencioso administrativo fica de fora.
    if "divida_pgfn" in caso or "divida_rfb_definitiva" in caso:
        return float(caso.get("divida_pgfn", 0)) + float(caso.get("divida_rfb_definitiva", 0))
    return float(caso.get("divida_consolidada", 0))

def classificar(capag: float, divida: float, irrecuperavel: list | None = None) -> dict:
    if divida <= 0:
        return dict(rating="n/d", obs="Informe a dívida (PGFN + RFB definitiva).")
    r = capag / divida
    motivos = [IRRECUPERAVEL.get(m, m) for m in (irrecuperavel or [])]
    if motivos:
        return dict(rating="D", razao=r, obs="Irrecuperável pelo art. 25 (independe da Capag): " + "; ".join(motivos))
    if r >= 1:
        return dict(rating="A/B", razao=r, obs="Capag cobre a dívida em 5 anos (art. 21): sem desconto. Divisão A x B não consta da Portaria.")
    return dict(rating="C", razao=r, obs="Capag < dívida: capacidade insuficiente (art. 21 §1º) — prazos/descontos graduados.")

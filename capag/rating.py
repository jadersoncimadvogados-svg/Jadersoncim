"""Classificação A/B/C/D.

VERIFICADO apenas em fonte secundária (Conjur, 29/08/2023): A = Capag >= 2x dívida; B = Capag >= 1x e < 2x.
NÃO automatizado: separação C x D (art. 24 — depende de grau de recuperabilidade: idade da inscrição,
garantias, suspensão, situação cadastral). Conferir o art. 24 no texto consolidado antes de usar em peça.
"""
def classificar(capag: float, divida: float) -> dict:
    if divida <= 0:
        return dict(rating="n/d", obs="Informe a dívida consolidada.")
    r = capag / divida
    if r >= 2: return dict(rating="A", razao=r, obs="Sem desconto; negocia-se só prazo/entrada.")
    if r >= 1: return dict(rating="B", razao=r, obs="Sem desconto.")
    return dict(rating="C/D", razao=r,
                obs="Capag < dívida: há espaço para desconto. Distinção C x D depende do art. 24 (verificar manualmente).")

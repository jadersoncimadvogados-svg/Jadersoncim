"""Capag-p simulada (fórmulas publicadas pela PGFN, pesos editáveis em parametros)."""


def capag_presumida(grupo, variaveis, P):
    """grupo: 'grupo2_pj_ativa_fora_simples' ou 'grupo1_pf'. variaveis: dict V1..Vn (R$)."""
    cfg = P["capag"][grupo]
    v = {k: float(x) for k, x in variaveis.items()}
    g = lambda k: v.get(k, 0.0)
    if grupo.startswith("grupo2"):
        if g("V6") != 0:
            v["V7"] = 0.0
        if g("V8") != 0:
            v["V9"] = v["V10"] = 0.0
    else:
        if g("V4") != 0:
            v["V6"] = v["V7"] = 0.0
    mult = sum(p * v.get(k, 0.0) for k, p in cfg["termos_multiplicados"].items())
    simples = sum(p * v.get(k, 0.0) for k, p in cfg["termos_simples"].items())
    return cfg["multiplicador"] * mult + simples


def verificar_consistencia(caso, P):
    """Compara a Capag oficial informada com a simulada; devolve lista de avisos."""
    avisos = []
    sim = caso.get("capag_simulacao")
    cap = caso.get("capag", {})
    if not sim:
        return avisos, None
    val = capag_presumida(sim["grupo"], sim["variaveis"], P)
    oficial = cap.get("capag_60m")
    if oficial:
        if abs(val - oficial) / max(oficial, 1) > 0.15:
            avisos.append(
                f"Capag-p simulada ({val:,.2f}) difere mais de 15% da informada do Regularize ({oficial:,.2f}). "
                "Confira o extrato oficial e os pesos/ano-base em parametros.")
    return avisos, val

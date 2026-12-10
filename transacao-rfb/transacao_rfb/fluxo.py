"""Fluxo de caixa projetado mensal, com e sem o serviço da transação."""
from .simulador import plano_pagamento
from .util import ym, add_meses, meses_entre, r2


def _mes_str(y, m):
    return f"{y:04d}-{m:02d}"


def projetar(caso, P, plano, prazo_total=None):
    f = caso["fluxo"]
    pr = caso.get("proposta", {})
    y0, m0 = ym(f["inicio"])
    ypg, mpg = ym(pr.get("inicio_pagamento") or f.get("inicio_pagamento") or f["inicio"])
    off = meses_entre((y0, m0), (ypg, mpg))
    n = plano["n"]
    horizonte = max(f.get("horizonte_meses", 0), off + n, off + 60)
    saz = f.get("sazonalidade") or [1.0] * 12
    outras_e = {x["mes"]: 0 for x in f.get("outras_entradas", [])}
    for x in f.get("outras_entradas", []):
        outras_e[x["mes"]] += x["valor"]
    outras_s = {x["mes"]: 0 for x in f.get("outras_saidas", [])}
    for x in f.get("outras_saidas", []):
        outras_s[x["mes"]] += x["valor"]
    caixa = f.get("caixa_inicial", 0.0)
    caixa_min = f.get("caixa_minimo", 0.0)
    rows = []
    for t in range(horizonte):
        y, m = add_meses(y0, m0, t)
        ms = _mes_str(y, m)
        receita = f["receita_mensal_inicial"] * (1 + f.get("crescimento_receita_anual", 0)) ** (t / 12) * saz[m - 1]
        deducoes = receita * f.get("deducoes_pct", 0)
        variaveis = receita * f.get("custos_variaveis_pct", 0)
        fixas = f.get("despesas_fixas_mensais", 0) * (1 + f.get("crescimento_despesas_anual", 0)) ** (t / 12)
        ebitda = receita - deducoes - variaveis - fixas
        lucro_trib = ebitda - f.get("depreciacao_mensal", 0)
        imposto = max(lucro_trib, 0) * f.get("imposto_lucro_pct", 0)
        capex = f.get("capex_mensal", 0)
        serv = f.get("servico_outras_dividas_mensal", 0)
        if f.get("servico_outras_dividas_ate") and ms > f["servico_outras_dividas_ate"]:
            serv = 0
        e, s = outras_e.get(ms, 0), outras_s.get(ms, 0)
        fco = ebitda - imposto - capex - serv + e - s
        k = t - off  # 0 = mês da entrada e da 1ª parcela
        entrada = plano["entrada"] if k == 0 else 0.0
        parcela = plano["parcelas"][k]["valor"] if 0 <= k < n else 0.0
        transacao = entrada + parcela
        livre = fco - transacao
        caixa += livre
        rows.append({"mes": ms, "receita": r2(receita), "deducoes": r2(deducoes), "custos_variaveis": r2(variaveis),
                     "despesas_fixas": r2(fixas), "ebitda": r2(ebitda), "imposto_lucro": r2(imposto), "capex": r2(capex),
                     "servico_outras_dividas": r2(serv), "outras_entradas": r2(e), "outras_saidas": r2(s),
                     "fco_pre_transacao": r2(fco), "entrada": r2(entrada), "parcela": r2(parcela),
                     "fluxo_livre": r2(livre), "caixa_acumulado": r2(caixa),
                     "cobertura": (round(fco / transacao, 2) if transacao > 0 else None)})
    com_parc = [r for r in rows if r["parcela"] > 0 or r["entrada"] > 0]
    cob = [r["cobertura"] for r in com_parc if r["cobertura"] is not None]
    min_caixa = min(rows, key=lambda r: r["caixa_acumulado"])
    abaixo = [r["mes"] for r in rows if r["caixa_acumulado"] < caixa_min]
    fco60 = sum(max(r["fco_pre_transacao"], 0) for r in rows[off:off + 60])
    metr = {
        "caixa_minimo_projetado": min_caixa["caixa_acumulado"], "mes_caixa_minimo": min_caixa["mes"],
        "caixa_minimo_exigido": caixa_min, "meses_abaixo_do_minimo": len(abaixo), "primeiro_mes_abaixo": abaixo[0] if abaixo else None,
        "cobertura_minima": min(cob) if cob else None, "cobertura_media": round(sum(cob) / len(cob), 2) if cob else None,
        "meses_cobertura_menor_1": sum(1 for c in cob if c < 1),
        "capag_estimada_pelo_fluxo_60m": r2(fco60), "offset_pagamento": off,
        "viavel": not abaixo,
    }
    return {"linhas": rows, "metricas": metr}


def prazo_minimo_viavel(caso, P, saldo, entrada_pct, prazo_max):
    """Menor prazo (meses) em que o caixa nunca fica abaixo do mínimo; None se nenhum até o teto."""
    cor = P["correcao"]
    for n in range(6, prazo_max + 1):
        pl = plano_pagamento(saldo, entrada_pct, n, cor["selic_mensal_projetada"], cor["adicional_mes_pagamento"])
        if projetar(caso, P, pl)["metricas"]["viavel"]:
            return n
    return None


def entrada_maxima_viavel(caso, P, saldo, prazo):
    """Maior entrada (em passos de 1%) com que o caixa nunca fica abaixo do mínimo, no prazo dado; None se nenhuma."""
    cor = P["correcao"]
    for centi in range(30, -1, -1):
        pl = plano_pagamento(saldo, centi / 100, prazo, cor["selic_mensal_projetada"], cor["adicional_mes_pagamento"])
        if projetar(caso, P, pl)["metricas"]["viavel"]:
            return centi / 100
    return None

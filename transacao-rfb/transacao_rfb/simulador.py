"""Simulador: desconto, depósitos, PF/BCN, precatórios, plano de pagamento e cenários."""
import datetime as dt

from .triagem import teto_desconto_pct, prazo_max, total_debitos, valor_debito, SITUACOES_ART29_II
from .util import pdata, r2


# ---------- depósitos e componentes ----------
def decompor(caso, imputacao="acrescimos_primeiro"):
    """Por débito, após converter depósitos em renda. Devolve lista de dicts e totais."""
    linhas = []
    for d in caso["debitos"]:
        mp = d.get("multa_penal_valor")
        if mp is None:
            mp = d["multa"] if d.get("multa_penal") else 0.0
        acr = d["multa"] - mp + d["juros"] + d["encargos"]
        princ, penal = d["principal"], mp
        dep = min(d.get("deposito", 0.0), valor_debito(d))
        rest = dep
        ordem = ["acr", "penal", "princ"] if imputacao == "acrescimos_primeiro" else ["princ", "acr", "penal"]
        for k in ordem:
            v = {"acr": acr, "penal": penal, "princ": princ}[k]
            t = min(v, rest)
            rest -= t
            if k == "acr":
                acr -= t
            elif k == "penal":
                penal -= t
            else:
                princ -= t
        linhas.append({"processo": d["processo"], "principal": r2(princ), "acrescimos_elegiveis": r2(acr),
                       "multa_penal": r2(penal), "deposito": r2(dep), "bruto": r2(valor_debito(d))})
    tot = {k: r2(sum(l[k] for l in linhas)) for k in ("principal", "acrescimos_elegiveis", "multa_penal", "deposito", "bruto")}
    return linhas, tot


# ---------- PF / BCN ----------
def pools_pf_bcn(caso, P, ref):
    pf = caso.get("pf_bcn") or {}
    ai = pf.get("aliquota_irpj", P["pf_bcn"]["aliq_irpj"])
    ac = pf.get("aliquota_csll", P["pf_bcn"]["aliq_csll"])
    ano = ref.year - 1
    pools, rejeitados = [], []
    if (pf.get("mudanca_controle") and pf.get("mudanca_ramo")) or pf.get("sucessora"):
        return [], ["PF/BCN impedido (mudança de controle e ramo cumuladas, ou sucessora)."]
    if caso["contribuinte"].get("regime") == "lucro_real":
        for nome, base, al in (("Prejuízo fiscal próprio (IRPJ)", pf.get("prejuizo_fiscal_proprio", 0), ai),
                               ("Base negativa CSLL própria", pf.get("base_negativa_proprio", 0), ac)):
            if base:
                pools.append({"origem": "próprio", "nome": nome, "saldo_base": base, "aliquota": al, "credito": r2(base * al)})
    elif pf.get("prejuizo_fiscal_proprio") or pf.get("base_negativa_proprio"):
        rejeitados.append("Saldos próprios desconsiderados: empresa fora do lucro real na data da transação.")
    for ced in pf.get("cedidos", []):
        vinc = pdata(ced.get("data_vinculo"))
        ok = ced.get("anuencia") and vinc and vinc <= dt.date(ano, 12, 31) and ced.get("lucro_real", True)
        if not ok:
            rejeitados.append(f"Cessão de {ced['cedente']} desconsiderada (anuência/vínculo/regime).")
            continue
        for nome, base, al in ((f"Prejuízo fiscal cedido — {ced['cedente']}", ced.get("prejuizo", 0), ai),
                               (f"Base negativa cedida — {ced['cedente']}", ced.get("base_negativa", 0), ac)):
            if base:
                pools.append({"origem": "cedido", "nome": nome, "saldo_base": base, "aliquota": al, "credito": r2(base * al)})
    pools.sort(key=lambda p: 0 if p["origem"] == "próprio" else 1)  # próprios antes dos cedidos
    return pools, rejeitados


def usar_pf_bcn(pools, limite):
    restante = max(limite, 0.0)
    usos = []
    for p in pools:
        u = min(p["credito"], restante)
        restante -= u
        usos.append({**p, "usado": r2(u), "saldo_base_consumido": r2(u / p["aliquota"]) if p["aliquota"] else 0.0,
                     "saldo_base_remanescente": r2(p["saldo_base"] - (u / p["aliquota"] if p["aliquota"] else 0))})
    return usos


# ---------- plano de pagamento ----------
def plano_pagamento(saldo, entrada_pct, n, selic_m, adicional):
    """Entrada no 1º mês (sem correção) + n parcelas; parcela k = base/n × (1 + Selic acumulada até k-1) + adicional × base/n.
    PREMISSA: entrada calculada sobre o saldo a pagar em dinheiro; percentual é negociado (norma não fixa)."""
    saldo = max(saldo, 0.0)
    entrada = r2(saldo * entrada_pct)
    resto = saldo - entrada
    base_i = resto / n if n else 0.0
    parcelas, acc = [], 1.0
    for k in range(1, n + 1):
        if k > 1:
            acc *= (1 + selic_m)
        parcelas.append({"k": k, "principal_parcela": r2(base_i), "correcao_selic": r2(base_i * (acc - 1)),
                         "adicional_1pct": r2(base_i * adicional), "valor": r2(base_i * acc + base_i * adicional)})
    return {"entrada": entrada, "parcelas": parcelas, "total": r2(entrada + sum(p["valor"] for p in parcelas)), "n": n}


def valor_presente(fluxos, taxa_m):
    return sum(v / (1 + taxa_m) ** t for t, v in fluxos)


# ---------- núcleo ----------
def simular(caso, P, ref, *, capag, classe, desconto_pedido=None, usar_pf=True, usar_prec=True,
            entrada_pct=None, prazo=None, imputacao="acrescimos_primeiro", rotulo="Proposta"):
    pr = caso.get("proposta", {})
    linhas, tot = decompor(caso, imputacao)
    total = total_debitos(caso)
    base = r2(total - tot["deposito"])
    teto_pct = teto_desconto_pct(caso, P)
    irrec = caso["contribuinte"].get("situacao") in SITUACOES_ART29_II
    pode_desc = irrec or classe in ("C", "D")
    teto_valor = r2(teto_pct * base)
    d_max = r2(min(teto_valor, tot["acrescimos_elegiveis"])) if pode_desc else 0.0
    if desconto_pedido is None:
        d_auto = base - max(capag or 0.0, tot["principal"])
        desconto = r2(max(0.0, min(d_auto, d_max)))
        origem = "hipótese: aproxima o total a pagar da Capag, respeitadas as travas"
    else:
        desconto = r2(desconto_pedido)
        origem = "informado pelo usuário"
    excede = desconto > d_max + 0.005
    saldo1 = r2(base - desconto)

    prec = sum(p["valor"] for p in caso.get("precatorios", [])) if usar_prec else 0.0
    prec_uso = r2(min(prec, saldo1))

    pools, rejeitados = pools_pf_bcn(caso, P, ref) if usar_pf else ([], [])
    limite_pf = r2(P["pf_bcn"]["limite_pct_saldo"] * saldo1)
    usos = usar_pf_bcn(pools, min(limite_pf, saldo1 - prec_uso))
    pf_uso = r2(sum(u["usado"] for u in usos))

    saldo_cash = r2(saldo1 - prec_uso - pf_uso)
    pmax, _ = prazo_max(caso, P)
    n = min(prazo or pr.get("prazo_meses") or pmax, pmax)
    ep = pr.get("entrada_pct", 0.10) if entrada_pct is None else entrada_pct
    cor = P["correcao"]
    plano = plano_pagamento(saldo_cash, ep, n, cor["selic_mensal_projetada"], cor["adicional_mes_pagamento"])
    fluxos = [(1, plano["entrada"])] + [(p["k"], p["valor"]) for p in plano["parcelas"]]
    vp = r2(valor_presente(fluxos, cor["selic_mensal_projetada"]))
    return {
        "rotulo": rotulo, "total_consolidado": r2(total), "depositos": tot["deposito"], "base": base,
        "principal_saldo": tot["principal"], "acrescimos_elegiveis": tot["acrescimos_elegiveis"], "multa_penal": tot["multa_penal"],
        "classe": classe, "capag": capag, "pode_desconto": pode_desc, "teto_pct": teto_pct, "teto_valor": teto_valor,
        "desconto_max": d_max, "desconto": desconto, "desconto_origem": origem, "desconto_excede_teto": excede,
        "desconto_pct_do_total": r2(100 * desconto / total) if total else 0.0,
        "saldo_pos_desconto": saldo1, "precatorios": prec_uso, "pf_bcn_limite": limite_pf, "pf_bcn_usos": usos,
        "pf_bcn_rejeitados": rejeitados, "pf_bcn_total": pf_uso, "saldo_a_parcelar": saldo_cash,
        "entrada_pct": ep, "prazo": n, "plano": plano, "total_pago_nominal": plano["total"],
        "valor_presente": vp, "linhas_debitos": linhas,
    }


def litigio(caso, P, prazo_anos=None):
    """Valor esperado de litigar: sum (1-p_êxito) × valor × correção Selic no período + custo adicional."""
    sel = P["correcao"]["selic_mensal_projetada"]
    anos = prazo_anos or caso.get("litigio", {}).get("prazo_anos", 5)
    fator = (1 + sel) ** (12 * anos)
    itens, ev = [], 0.0
    for d in caso["debitos"]:
        p = d.get("prob_exito")
        if p is None:
            continue
        v = valor_debito(d)
        esp = (1 - p) * v * fator
        ev += esp
        itens.append({"processo": d["processo"], "valor": v, "prob_exito": p, "esperado": r2(esp)})
    custo = caso.get("litigio", {}).get("custo_adicional", 0.0)
    return {"itens": itens, "prazo_anos": anos, "fator_selic": round(fator, 4), "custo_adicional": custo,
            "valor_esperado": r2(ev + custo), "completo": len(itens) == len(caso["debitos"])}


def cenarios(caso, P, ref):
    pr = caso.get("proposta", {})
    cap = caso.get("capag") or {}
    classe = cap.get("classe")
    capag = cap.get("capag_60m")
    irrec = caso["contribuinte"].get("situacao") in SITUACOES_ART29_II
    imput = pr.get("imputacao_deposito", "acrescimos_primeiro")
    usar_pf = bool(pr.get("usar_pf_bcn") or (caso.get("pf_bcn") or {}).get("usar"))
    out = []
    prop = simular(caso, P, ref, capag=capag, classe=classe, desconto_pedido=pr.get("desconto_pedido"),
                   usar_pf=usar_pf, imputacao=imput, rotulo="1. Proposta (Capag oficial)")
    out.append(prop)
    out.append(simular(caso, P, ref, capag=capag, classe="A", usar_pf=False, usar_prec=False, prazo=60,
                       entrada_pct=pr.get("entrada_pct", 0.10), imputacao=imput,
                       rotulo="2. Referência: pagar tudo, sem desconto, 60 meses"))
    if cap.get("capag_efetiva_60m"):
        out.append(simular(caso, P, ref, capag=cap["capag_efetiva_60m"], classe=cap.get("classe_efetiva_hipotetica", "C"),
                           usar_pf=usar_pf, imputacao=imput,
                           rotulo="3. Hipótese: Capag-e aceita (pedido de revisão)"))
    ed = caso.get("edital")
    if ed:
        base = prop["base"]
        acr = prop["acrescimos_elegiveis"]
        d = r2(min(ed.get("desconto_pct", 0) * base, acr))
        s = simular(caso, P, ref, capag=capag, classe="C", desconto_pedido=d, usar_pf=False, usar_prec=False,
                    prazo=ed.get("prazo_meses"), entrada_pct=ed.get("entrada_pct", 0.0), imputacao=imput,
                    rotulo="4. Adesão a edital" + ("" if ed.get("verificado") else " (NÃO VERIFICADO)"))
        out.append(s)
    return out, litigio(caso, P)

"""Triagem de elegibilidade. Cada regra cita o artigo; bloqueios impedem 'pronto para protocolar'."""
import datetime as dt

from .util import brl, pdata, fdata

OK, BLOQ, ALERTA, INFO = "OK", "BLOQUEIO", "ALERTA", "INFO"

SITUACOES_ART29_II = {"recuperacao_judicial", "recuperacao_extrajudicial", "falencia", "liquidacao", "intervencao"}
ENTES_ART29_III_IV = {"autarquia", "fundacao", "empresa_publica_federal", "estado", "df", "municipio"}


def valor_debito(d):
    return d["principal"] + d["multa"] + d["juros"] + d["encargos"]


def total_debitos(caso):
    return sum(valor_debito(d) for d in caso["debitos"])


def e_art8(caso, P):
    return caso["contribuinte"]["tipo"] in P["tipos_art8"]


def modalidade(caso, P):
    c = caso["contribuinte"]
    total = total_debitos(caso)
    if c.get("situacao") in SITUACOES_ART29_II:
        return "individual", "Portaria 555, art. 29, II (recuperação/falência/liquidação/intervenção: qualquer valor)"
    if c.get("ente_publico") in ENTES_ART29_III_IV:
        return "individual", "Portaria 555, art. 29, III e IV"
    if total >= P["faixas"]["simplificada_ate"]:
        return "individual", "Portaria 555, arts. 29, I, e 32 (R$ 10 milhões ou mais)"
    if total >= P["faixas"]["adesao_ate"]:
        return "simplificada", "Portaria 555, arts. 29, § 1º, e 36 (R$ 1 milhão a menos de R$ 10 milhões)"
    return "adesao", "Portaria 555, art. 29, § 2º (abaixo de R$ 1 milhão: só adesão a edital; proposta individual é indeferida)"


def prazo_max(caso, P):
    pm = P["prazo_max_meses"]
    if any(d.get("previdenciario") for d in caso["debitos"]):
        return pm["previdenciario"], "contribuição previdenciária (CF art. 195; Portaria 555, art. 16)"
    if e_art8(caso, P):
        return pm["art8"], "art. 8º (Portaria 555, arts. 8º e 15)"
    return pm["padrao"], "regra geral (Portaria 555, art. 15)"


def teto_desconto_pct(caso, P):
    return P["teto_desconto_pct"]["art8" if e_art8(caso, P) else "padrao"]


def teste_contumaz(caso, P):
    dc = caso.get("devedor_contumaz") or {}
    cfg = P["contumaz"]
    irregular = dc.get("irregular_fora_contencioso", 0.0)
    ativo = dc.get("ativo_total", 0.0)
    substancial = irregular >= cfg["valor_minimo"] and ativo > 0 and irregular > cfg["pct_ativo"] * ativo
    reiterada = (dc.get("periodos_consecutivos", 0) >= cfg["periodos_consecutivos"]
                 or dc.get("periodos_alternados_12m", 0) >= cfg["periodos_alternados"])
    injustificada = not dc.get("justificativa_objetiva", False)
    return substancial, reiterada, injustificada


def triar(caso, P, hoje=None):
    c = caso["contribuinte"]
    pr = caso.get("proposta", {})
    ref = pdata(pr.get("data_protocolo_prevista")) or hoje or dt.date.today()
    R = []

    def add(id_, titulo, status, detalhe, base):
        R.append({"id": id_, "titulo": titulo, "status": status, "detalhe": detalhe, "base": base})

    total = total_debitos(caso)
    mod, base_mod = modalidade(caso, P)

    # 1. Contencioso
    fora = [d["processo"] for d in caso["debitos"]
            if not (d.get("contencioso_ativo") and d.get("exigibilidade_suspensa"))]
    if fora:
        add("contencioso", "Débito em contencioso administrativo com exigibilidade suspensa", BLOQ,
            "Fora do contencioso (declarado e não pago, sem litígio ou inscrito em dívida ativa): " + ", ".join(fora)
            + ". Esses débitos seguem para a PGFN (Portaria PGFN 6.757/2022), não para a RFB.",
            "Portaria 555, art. 1º, parágrafo único")
    else:
        add("contencioso", "Débito em contencioso administrativo com exigibilidade suspensa", OK,
            f"{len(caso['debitos'])} processo(s) em impugnação/manifestação/recurso.", "Portaria 555, art. 1º; CTN, art. 151, III")

    if not caso.get("todos_debitos_elegiveis_listados", True):
        add("parcial", "Transação parcial", ALERTA,
            "Nem todos os débitos elegíveis foram listados: só a critério da RFB; não presumir aceitação.",
            "Portaria 555, art. 9º, I (red. Portaria 767/2026)")

    # 2. Faixa / modalidade
    st = BLOQ if mod == "adesao" else OK
    add("faixa", "Faixa de valor e modalidade", st,
        f"Total em contencioso listado: {brl(total)} → modalidade: {mod.upper()}. "
        + ("Proposta individual será INDEFERIDA; só adesão a edital." if mod == "adesao" else ""),
        base_mod + ". Valor medido sobre os débitos efetivamente listados (art. 29, § 3º).")

    # 3. DTE
    add("dte", "Adesão ao Domicílio Tributário Eletrônico (DTE)", OK if c.get("dte_ativo") else BLOQ,
        "DTE ativo." if c.get("dte_ativo") else "Sem DTE. Optar pelo DTE antes de protocolar e mantê-lo durante toda a transação.",
        "Portaria 555, art. 5º, XI")

    # 4. Rescisão anterior
    resc = pdata(c.get("rescisao_anterior"))
    if resc and not c.get("rescisao_anterior_por_falencia_liquidacao"):
        meses = (ref.year - resc.year) * 12 + ref.month - resc.month - (1 if ref.day < resc.day else 0)
        if meses < P["rescisao_quarentena_meses"]:
            add("rescisao", "Sem transação rescindida nos últimos 2 anos", BLOQ,
                f"Rescisão em {fdata(resc)} ({meses} meses antes do protocolo previsto).",
                "Portaria 555, art. 18; Lei 13.988, art. 4º, § 4º")
        else:
            add("rescisao", "Sem transação rescindida nos últimos 2 anos", OK, f"Rescisão em {fdata(resc)}: quarentena cumprida.",
                "Portaria 555, art. 18")
    else:
        add("rescisao", "Sem transação rescindida nos últimos 2 anos", OK, "Sem rescisão anterior informada.", "Portaria 555, art. 18")

    # 5. Regularidade
    add("regularidade", "Regularidade fiscal com RFB e PGFN", OK if c.get("regularidade_rfb_pgfn") else BLOQ,
        "Regular." if c.get("regularidade_rfb_pgfn") else "Há irregularidade fora do contencioso. Regularizar ou parcelar antes; débitos novos devem ser regularizados em 90 dias.",
        "Portaria 555, art. 5º, XV")

    # 6. Devedor contumaz
    sub, rei, inj = teste_contumaz(caso, P)
    n = sum([sub, rei, inj])
    desc = (f"Substancial: {'SIM' if sub else 'não'}; reiterada: {'SIM' if rei else 'não'}; injustificada: {'SIM' if inj else 'não'}. "
            "Débito com exigibilidade suspensa não conta como irregular (art. 11, §§ 3º e 9º) — informar só o que está FORA do contencioso.")
    add("contumaz", "Não ser devedor contumaz", BLOQ if n == 3 else (ALERTA if n == 2 else OK), desc,
        "LC 225/2026, arts. 11 a 16; Portaria 555, art. 15, V; Lei 13.988, art. 5º")

    # 7. Multa penal / simples / previdenciário
    penal = [d["processo"] for d in caso["debitos"] if d.get("multa_penal")]
    if penal:
        add("multa_penal", "Multa de natureza penal", INFO,
            "Não pode ser reduzida; excluída da base de desconto: " + ", ".join(penal), "Lei 13.988, art. 5º, I")
    if any(d.get("simples") for d in caso["debitos"]):
        add("simples", "Débito do Simples Nacional", ALERTA,
            "Transacionável (LC 174/2020, art. 2º), mas a Portaria 555 não traz regra específica: confirmar tratamento com a RFB.",
            "LC 174/2020, art. 2º")
    pmax, pbase = prazo_max(caso, P)
    add("prazo_max", "Prazo máximo de parcelamento", INFO, f"{pmax} meses — {pbase}.", "Portaria 555, arts. 8º, 15 e 16")

    # 8. Prazo e desconto pedidos
    prazo_pedido = pr.get("prazo_meses")
    if prazo_pedido and prazo_pedido > pmax:
        add("prazo_pedido", "Prazo proposto dentro do teto", BLOQ, f"Prazo proposto {prazo_pedido} > máximo {pmax} meses.", "Portaria 555, arts. 15 e 16")
    teto = teto_desconto_pct(caso, P)
    add("teto_desc", "Teto de desconto", INFO,
        f"{teto * 100:.0f}% do total transacionado; apenas sobre multa, juros e encargos; nunca sobre o principal; só para classe C/D.",
        "Portaria 555, arts. 8º e 15; Lei 13.988, art. 11")

    # 9. Classe
    classe = (caso.get("capag") or {}).get("classe")
    irrec = c.get("situacao") in SITUACOES_ART29_II
    if not classe and not irrec:
        add("classe", "Classe oficial da Capag informada", BLOQ,
            "Informe a classe (A–D) do Regularize > Sistema de Negociações > Capacidade de Pagamento.", "Portaria PGFN 6.757, arts. 19 a 26; Portaria 555, art. 19")
    elif irrec:
        add("classe", "Classe da Capag", INFO, "Irrecuperável por definição (art. 25 da Portaria PGFN 6.757), independentemente da Capag.", "Portaria PGFN 6.757, art. 25")
    elif classe in ("A", "B"):
        add("classe", "Classe da Capag", ALERTA,
            f"Classe {classe}: paga em até 60 meses SEM DESCONTO. A transação só dá prazo; avalie se compensa confessar e desistir da tese.",
            "Lei 13.988, art. 11, I; Portaria 555, art. 7º, III")
    else:
        add("classe", "Classe da Capag", OK, f"Classe {classe}: desconto/prazo ampliado possível, dentro dos tetos.", "Portaria 555, art. 7º, III")

    # 10. PF/BCN
    pf = caso.get("pf_bcn") or {}
    if pr.get("usar_pf_bcn") or pf.get("usar"):
        if pf.get("mudanca_controle") and pf.get("mudanca_ramo"):
            add("pfbcn_mudanca", "PF/BCN: mudança de controle e de ramo", BLOQ, "Mudança de controle e de ramo, cumuladas, impedem o uso.", "Portaria 555, arts. 20 a 26")
        if pf.get("sucessora"):
            add("pfbcn_sucessora", "PF/BCN: sucessora", BLOQ, "Sucessora por incorporação, fusão ou cisão não usa saldo da sucedida.", "Portaria 555, arts. 20 a 26")
        if c.get("regime") != "lucro_real" and not pf.get("cedidos"):
            add("pfbcn_regime", "PF/BCN: empresa fora do lucro real", BLOQ,
                "Fora do lucro real na data da transação só usa saldo cedido por empresa do grupo no lucro real.", "Portaria 555, arts. 20 a 26")
        add("pfbcn_excepcional", "PF/BCN é hipótese excepcional", ALERTA,
            "A RFB só admite PF/BCN a critério, em caso excepcional; limite de 70% do saldo após descontos. Risco de glosa por 5 anos (pagamento à vista em 30 dias, sob pena de rescisão).",
            "Portaria 555, arts. 7º, parágrafo único, e 20 a 23")
        ano = ref.year - 1
        for ced in pf.get("cedidos", []):
            vinc = pdata(ced.get("data_vinculo"))
            motivos = []
            if not ced.get("anuencia"):
                motivos.append("sem anuência expressa do cedente")
            if not vinc or vinc > dt.date(ano, 12, 31):
                motivos.append(f"vínculo societário ({fdata(vinc)}) não é anterior a 31/12/{ano}")
            if not ced.get("lucro_real", True):
                motivos.append("cedente fora do lucro real")
            if motivos:
                add("pfbcn_cessao_" + ced["cedente"][:12], f"PF/BCN cedido por {ced['cedente']}", BLOQ, "; ".join(motivos) + ".",
                    "Portaria 555, arts. 20 a 26")

    # 11. Desconto pedido x classe
    dp = pr.get("desconto_pedido")
    if dp and classe in ("A", "B") and not irrec:
        add("desc_classe", "Desconto pedido x classe", BLOQ, f"Desconto pedido ({brl(dp)}) incompatível com classe {classe}.", "Lei 13.988, art. 11, I")

    # 12. Prazos processuais correndo
    janela = ref + dt.timedelta(days=P["analise_media_dias"])
    for d in caso["debitos"]:
        pp = pdata(d.get("proximo_prazo_processual"))
        if pp and pp <= janela and not d.get("prazo_processual_atendido"):
            add("prazo_proc_" + d["processo"][-8:], f"Prazo processual do PAF {d['processo']}", ALERTA,
                f"Vence em {fdata(pp)} ({d.get('descricao_prazo', 'prazo processual')}), dentro da janela de análise. A proposta NÃO suspende prazos: protocolar a peça processual.",
                "Portaria 555, art. 13 (red. 04/12/2026)")

    # 13. Assinatura / alçada
    if total > P["limite_assinatura_dois_auditores"]:
        add("alcada", "Alçada de assinatura", INFO, "Acima de R$ 500 mi: termo também assinado pelo chefe da Enat, delegado dirigente e subsecretário.", "Portaria 555, art. 35, § 1º")

    # 14. Capag única com PGFN
    pg = (caso.get("pgfn") or {})
    if pg.get("divida_inscrita"):
        add("pgfn", "Dívida inscrita na PGFN", ALERTA,
            f"{brl(pg['divida_inscrita'])} inscritos. A Capag é única para RFB e PGFN: planeje o passivo federal inteiro; termos da RFB costumam exigir compromisso de transacionar também na PGFN.",
            "Portaria PGFN 6.757, art. 21; Portaria 555, art. 19")

    bloqueios = [r for r in R if r["status"] == BLOQ]
    alertas = [r for r in R if r["status"] == ALERTA]
    return {"total": total, "modalidade": mod, "base_modalidade": base_mod, "prazo_max": pmax,
            "teto_pct": teto, "classe": classe, "irrecuperavel_por_definicao": irrec,
            "regras": R, "bloqueios": bloqueios, "alertas": alertas, "data_ref": ref}

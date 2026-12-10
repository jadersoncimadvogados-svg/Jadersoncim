"""Checklist documental. 'obrigatorio' bloqueia o status 'pronto'."""

ITENS = [
    # (chave, descrição, base, obrigatório, modalidades, condição)
    ("procuracao_ecac", "Procuração eletrônica no e-CAC e comprovação de opção pelo DTE", "Portaria 555, art. 5º, XI", True, ("individual", "simplificada"), None),
    ("extrato_capag", "Extrato da Capag-p (Regularize > Negociar Dívida > Sistema de Negociações > Capacidade de Pagamento)", "Portaria 555, art. 19", True, ("individual", "simplificada"), None),
    ("relacao_processos", "Relação dos processos administrativos (PAF, tributo, período, fase, valor atualizado) extraída do e-CAC", "Prática", True, ("individual", "simplificada"), None),
    ("balanco", "Balanço patrimonial, demonstração de resultados acumulados e do resultado desde o último exercício", "Portaria 555, art. 32, § 1º", True, ("individual",), None),
    ("fluxo_caixa", "Relatório gerencial de fluxo de caixa e sua projeção", "Portaria 555, art. 32, § 1º", True, ("individual", "simplificada"), None),
    ("grupo_economico", "Descrição das sociedades do grupo, de fato ou de direito", "Portaria 555, art. 32, § 1º", True, ("individual",), None),
    ("relacao_credores", "Relação nominal de credores (natureza, classificação, valor atualizado, registros contábeis)", "Portaria 555, art. 32, § 1º", True, ("individual",), None),
    ("relacao_bens", "Relação de bens e direitos no País e no exterior, com localização, destinação e laudo de avaliação assinado por profissional habilitado", "Portaria 555, art. 32, § 1º e inc. V", True, ("individual",), None),
    ("declaracao_interposta", "Declaração de que não usa pessoa interposta (assinada)", "Portaria 555, art. 32, VI", True, ("individual",), None),
    ("declaracao_alienacao", "Declaração sobre alienação/oneração/ocultação de bens (assinada)", "Portaria 555, art. 32, VII", True, ("individual",), None),
    ("compromisso_bens", "Compromisso de não alienar/onerar bens sem comunicar a RFB (assinado)", "Portaria 555, art. 32, VIII", True, ("individual",), None),
    ("docs_pf_bcn", "Demonstrativo da Parte B do e-Lalur/e-Lacs com saldos; se cedidos: anuência expressa do cedente e prova do controle", "Portaria 555, arts. 20 a 26", True, ("individual", "simplificada"), "pf_bcn"),
    ("rel_administrador_judicial", "Relatório do administrador judicial (ativos arrecadados, credores, ordem de pagamento)", "Portaria 555, art. 29-A, § 2º", True, ("individual",), "falencia"),
    ("laudo_capag_e", "Dossiê de revisão da Capag (laudo, balanço, DRE, fluxo método direto, bens, credores, extratos)", "Portaria PGFN 6.757, arts. 27 a 34-B", False, ("individual", "simplificada"), "capag_e"),
    ("procuracao_advogado", "Procuração do advogado e documentos societários do representante legal", "Prática", True, ("individual", "simplificada"), None),
]


def avaliar(caso, mod):
    disp = caso.get("documentos_disponiveis", {})
    usa_pf = bool(caso.get("proposta", {}).get("usar_pf_bcn") or (caso.get("pf_bcn") or {}).get("usar"))
    falencia = caso["contribuinte"].get("situacao") == "falencia"
    capag_e = bool((caso.get("capag") or {}).get("capag_efetiva_60m"))
    out = []
    for chave, desc, base, obr, mods, cond in ITENS:
        if mod not in mods:
            continue
        if cond == "pf_bcn" and not usa_pf:
            continue
        if cond == "falencia" and not falencia:
            continue
        if cond == "capag_e" and not capag_e:
            continue
        out.append({"chave": chave, "descricao": desc, "base": base, "obrigatorio": obr, "ok": bool(disp.get(chave))})
    return out


def pendencias(itens):
    return [i for i in itens if i["obrigatorio"] and not i["ok"]]

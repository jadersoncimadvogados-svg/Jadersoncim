"""Orquestra o pacote: triagem → simulação → fluxo → peças → gate. NÃO protocola."""
import datetime as dt
import shutil
import subprocess
from pathlib import Path

from docx import Document

from . import agenda as ag, capag as cg, checklist as ck, parametros, pecas, planilha, simulador, triagem as tg
from .docx_util import Doc
from .fluxo import projetar, prazo_minimo_viavel, entrada_maxima_viavel
from .util import brl, fdata, pdata, ler_json, pct

OBRIGATORIOS = ["contribuinte", "debitos", "capag", "proposta"]
CAMPOS_DEBITO = ["processo", "tributo", "principal", "multa", "juros", "encargos"]


def validar_caso(caso):
    erros = []
    for k in OBRIGATORIOS:
        if k not in caso:
            erros.append(f"campo obrigatório ausente: {k}")
    if erros:
        return erros
    for i, d in enumerate(caso["debitos"]):
        for k in CAMPOS_DEBITO:
            if k not in d:
                erros.append(f"debitos[{i}] sem '{k}'")
        for k in ("principal", "multa", "juros", "encargos"):
            if isinstance(d.get(k), (int, float)) and d[k] < 0:
                erros.append(f"debitos[{i}].{k} negativo")
    if not caso["debitos"]:
        erros.append("nenhum débito informado")
    t = caso["contribuinte"].get("tipo")
    if not t:
        erros.append("contribuinte.tipo ausente (demais, PF, MEI, ME, EPP, SANTA_CASA, COOPERATIVA, OSC, ENSINO)")
    pr = caso["proposta"]
    if pr.get("entrada_pct") is not None and not 0 <= pr["entrada_pct"] < 1:
        erros.append("proposta.entrada_pct deve estar entre 0 e 1")
    return erros


def _texto_docx(caminho):
    d = Document(caminho)
    partes = [p.text for p in d.paragraphs]
    for t in d.tables:
        for r in t.rows:
            partes += [c.text for c in r.cells]
    return "\n".join(partes)


def analisar(caso, P, hoje=None):
    """Tudo que é cálculo, sem escrever arquivos. Devolve dicionário de resultados."""
    ref = pdata(caso["proposta"].get("data_protocolo_prevista")) or hoje or dt.date.today()
    tri = tg.triar(caso, P, hoje)
    cens, lit = simulador.cenarios(caso, P, ref)
    s = cens[0]
    if s["desconto_excede_teto"]:
        tri["regras"].append({"id": "desc_teto", "titulo": "Desconto pedido dentro do teto", "status": tg.BLOQ,
                              "detalhe": f"Desconto {brl(s['desconto'])} > máximo permitido {brl(s['desconto_max'])} (65%/70% da base, só sobre acréscimos, só classe C/D).",
                              "base": "Portaria 555, arts. 8º e 15; Lei 13.988, art. 11"})
        tri["bloqueios"] = [r for r in tri["regras"] if r["status"] == tg.BLOQ]
    cav, capag_sim = cg.verificar_consistencia(caso, P)
    fl = projetar(caso, P, s["plano"]) if caso.get("fluxo") else None
    prazo_min = ent_max = None
    if fl:
        prazo_min = prazo_minimo_viavel(caso, P, s["saldo_a_parcelar"], s["entrada_pct"], tri["prazo_max"])
        if prazo_min is None:
            ent_max = entrada_maxima_viavel(caso, P, s["saldo_a_parcelar"], tri["prazo_max"])
    avisos = list(cav)
    cap = caso.get("capag") or {}
    if cap.get("classe") in ("A", "B") and not tri["irrecuperavel_por_definicao"]:
        avisos.append("Classe A/B: sem desconto. O ganho da transação é só prazo (e a perda é a tese). Compare com litigar e com parcelamento ordinário.")
    if capag_sim is not None and cap.get("capag_60m") and capag_sim > tri["total"]:
        avisos.append(f"A Capag-p simulada ({brl(capag_sim)}) supera a dívida ({brl(tri['total'])}): desconto é improvável; o trabalho que gera valor é a Capag-e (laudo e demonstrativos).")
    if lit["completo"] and lit["valor_esperado"] < s["total_pago_nominal"]:
        avisos.append(f"Valor esperado de litigar ({brl(lit['valor_esperado'])}) é MENOR que o total pago na transação ({brl(s['total_pago_nominal'])}). Em tese forte, transacionar pode ser pior que litigar.")
    elif not lit["completo"]:
        avisos.append("Comparação com o litígio incompleta: informe 'prob_exito' em todos os débitos. Transacionar é confessar e desistir da tese.")
    if fl and not fl["metricas"]["viavel"]:
        m = fl["metricas"]
        avisos.append(f"O fluxo projetado NÃO sustenta o plano: caixa abaixo do mínimo em {m['meses_abaixo_do_minimo']} mês(es) (a partir de {m['primeiro_mes_abaixo']}). "
                      + (f"Menor prazo viável: {prazo_min} meses." if prazo_min else
                      (f"Nenhum prazo até o teto de {tri['prazo_max']} meses resolve com entrada de {pct(s['entrada_pct'], 0)}; com {tri['prazo_max']} meses a maior entrada viável é {pct(ent_max, 0)}. " if ent_max is not None
                       else f"Nenhum prazo nem entrada resolve até o teto de {tri['prazo_max']} meses: reestruturar. ") + "Parcela atrasada = rescisão."))
    if fl and fl["metricas"]["capag_estimada_pelo_fluxo_60m"] < tri["total"] + (caso.get("pgfn") or {}).get("divida_inscrita", 0) and cap.get("classe") in ("A", "B"):
        avisos.append(f"O FCO de 60 meses ({brl(fl['metricas']['capag_estimada_pelo_fluxo_60m'])}) é menor que o passivo federal: há base para pedir revisão da Capag (Capag-e) e tentar classe C/D.")
    if any(c["rotulo"].startswith("4.") and "NÃO VERIFICADO" in c["rotulo"] for c in cens):
        avisos.append("Edital: prazo e percentuais NÃO foram conferidos. Compare com o edital vigente antes de protocolar.")
    avisos.append(f"Selic mensal projetada = {pct(P['correcao']['selic_mensal_projetada'])} é premissa; o custo real das parcelas depende da Selic efetiva.")
    return {"ref": ref, "tri": tri, "cens": cens, "s": s, "lit": lit, "fluxo": fl, "prazo_min": prazo_min, "avisos": avisos,
            "capag_sim": capag_sim, "entrada_max": ent_max}


def gerar(caso, P, saida, hoje=None, pdf=False, arquivo_conferencia=parametros.CONFERENCIA):
    erros = validar_caso(caso)
    if erros:
        raise ValueError("Caso inválido:\n - " + "\n - ".join(erros))
    A = analisar(caso, P, hoje)
    ref, tri, s, fl = A["ref"], A["tri"], A["s"], A["fluxo"]
    out = Path(saida)
    if out.exists():
        shutil.rmtree(out)
    pp, pc, pi = out / "01_PARA_PROTOCOLO", out / "02_CONTINGENTES", out / "03_INTERNO"
    for p in (pp, pc, pi):
        p.mkdir(parents=True)

    itens = ck.avaliar(caso, tri["modalidade"])
    caso["_checklist"] = itens
    mod = tri["modalidade"]
    arqs = []
    if mod != "adesao":
        pecas.proposta(caso, P, tri, s, fl, ref, pp / "01_Proposta_de_Transacao.docx")
        arqs.append(pp / "01_Proposta_de_Transacao.docx")
        if mod == "individual":
            pecas.declaracoes(caso, ref, pp / "02_Declaracoes_art32.docx")
            arqs.append(pp / "02_Declaracoes_art32.docx")
        planilha.anexo_protocolo(caso, s, fl, pp / "03_Anexo_Plano_de_Pagamento_e_Fluxo_de_Caixa.xlsx")
        arqs.append(pp / "03_Anexo_Plano_de_Pagamento_e_Fluxo_de_Caixa.xlsx")
        pecas.pedido_revisao_capag(caso, ref, pc / "Pedido_de_revisao_da_Capag.docx")
        pecas.recurso_indeferimento(caso, ref, pc / "Recurso_contra_indeferimento.docx")
        pecas.desistencias(caso, ref, pc / "Desistencias_pos_termo.docx")
    eventos = ag.montar(caso, P, ref)
    (pi / "AGENDA_DUPLA.ics").write_text(ag.ics(eventos), encoding="utf-8")
    planilha.interno(caso, tri, A["cens"], A["lit"], fl, eventos, itens, A["capag_sim"], A["prazo_min"], pi / "SIMULACAO_INTERNA.xlsx")

    # ---- Gate ----
    pend = []
    for r in tri["bloqueios"]:
        pend.append(f"BLOQUEIO — {r['titulo']}: {r['detalhe']} ({r['base']})")
    ok_conf, msg_conf = parametros.status_conferencia(P, ref, arquivo_conferencia)
    if not ok_conf:
        pend.append("PARÂMETROS — " + msg_conf)
    for f in arqs:
        if f.suffix == ".docx":
            n = _texto_docx(f).count("[PREENCHER")
            if n:
                pend.append(f"PREENCHIMENTO — {f.name}: {n} campo(s) [PREENCHER] pendente(s)")
    for i in ck.pendencias(itens):
        pend.append(f"DOCUMENTO — {i['descricao']} ({i['base']})")
    pronto = not pend
    if pdf and shutil.which("soffice"):
        for f in arqs + list(pc.glob("*.docx")):
            if f.suffix == ".docx":
                subprocess.run(["soffice", "--headless", "--convert-to", "pdf", "--outdir", str(f.parent), str(f)], capture_output=True, timeout=180)

    _parecer(caso, P, A, itens, pend, pronto, pi / "PARECER_INTERNO.docx")
    _leiame(caso, P, A, itens, pend, pronto, eventos, out / "00_LEIA-ME_PROTOCOLO.md")
    caso.pop("_checklist", None)
    return {"pronto": pronto, "pendencias": pend, "avisos": A["avisos"], "analise": A, "saida": str(out)}


def _parecer(caso, P, A, itens, pend, pronto, caminho):
    tri, s, lit, fl = A["tri"], A["s"], A["lit"], A["fluxo"]
    d = Doc("PARECER INTERNO DE ELEGIBILIDADE E SIMULAÇÃO — NÃO PROTOCOLAR")
    d.p(f"Contribuinte: {caso['contribuinte'].get('razao_social', '—')} — referência {fdata(A['ref'])} — parâmetros v{P['versao']}", recuo=False)
    d.p("STATUS: " + ("PRONTO PARA PROTOCOLO MANUAL" if pronto else "NÃO PRONTO — há pendências"), negrito=True, recuo=False)
    if pend:
        d.lista(pend)
    d.secao("1. Triagem de elegibilidade")
    d.tabela(["Regra", "Status", "Detalhe", "Base"], [[r["titulo"], r["status"], r["detalhe"], r["base"]] for r in tri["regras"]])
    d.secao("2. Cenários lado a lado")
    d.tabela(["Cenário", "Desconto", "PF/BCN", "Prazo", "1ª parcela", "Total pago", "VP"],
             [[c["rotulo"], brl(c["desconto"]), brl(c["pf_bcn_total"]), c["prazo"], brl(c["plano"]["parcelas"][0]["valor"]) if c["plano"]["parcelas"] else "—",
               brl(c["total_pago_nominal"]), brl(c["valor_presente"])] for c in A["cens"]])
    d.p(f"Litigar: valor esperado a pagar em {lit['prazo_anos']} anos = {brl(lit['valor_esperado'])}" + ("" if lit["completo"] else " (INCOMPLETO: faltam probabilidades de êxito)"), recuo=False)
    d.p(f"Origem do desconto simulado: {s['desconto_origem']}. É hipótese de simulação, não regra da norma.", recuo=False)
    if fl:
        m = fl["metricas"]
        d.secao("3. Fluxo de caixa projetado")
        d.tabela(["Métrica", "Valor"], [["Caixa mínimo projetado", f"{brl(m['caixa_minimo_projetado'])} em {m['mes_caixa_minimo']}"],
                                         ["Caixa mínimo exigido", brl(m["caixa_minimo_exigido"])],
                                         ["Meses abaixo do mínimo", m["meses_abaixo_do_minimo"]],
                                         ["Cobertura mínima / média (FCO ÷ transação)", f"{m['cobertura_minima']} / {m['cobertura_media']}"],
                                         ["FCO somado nos 60 meses (hipótese de Capag-e)", brl(m["capag_estimada_pelo_fluxo_60m"])],
                                         ["Menor prazo viável", A["prazo_min"] or "nenhum até o teto"]])
    d.secao("4. Alertas e pontos cegos")
    d.lista(A["avisos"])
    d.secao("5. Checklist documental")
    d.tabela(["Item", "Obrig.", "Situação"], [[i["descricao"], "Sim" if i["obrigatorio"] else "Não", "ok" if i["ok"] else "PENDENTE"] for i in itens])
    d.salvar(caminho)


def _leiame(caso, P, A, itens, pend, pronto, eventos, caminho):
    tri, s = A["tri"], A["s"]
    L = [f"# Roteiro de protocolo — {caso['contribuinte'].get('razao_social', '')}", "",
         f"**Status:** {'PRONTO PARA PROTOCOLO MANUAL' if pronto else 'NÃO PRONTO'}  ",
         f"**Modalidade:** {tri['modalidade']} — {tri['base_modalidade']}  ",
         f"**Total listado:** {brl(tri['total'])} | **Desconto simulado:** {brl(s['desconto'])} | **PF/BCN:** {brl(s['pf_bcn_total'])} | **Parcelar:** {brl(s['saldo_a_parcelar'])} em {s['prazo']}x", ""]
    L += ["## Pendências", ""] + ([f"- {p}" for p in pend] or ["- nenhuma"]) + ["", "## Alertas", ""] + [f"- {a}" for a in A["avisos"]]
    L += ["", "## Este programa não protocola", "",
          "Não há integração pública com e-CAC/Regularize. O protocolo é manual, com login gov.br (conta prata ou ouro) do cliente ou procuração eletrônica no e-CAC.", "",
          "## Passo a passo (manual)", "",
          "1. Confirmar que o DTE está ativo e a procuração eletrônica cadastrada no e-CAC.",
          "2. Conferir os prazos processuais de cada PAF (aba Agenda dupla): a proposta **não suspende prazos** (art. 13). Protocolar as peças processuais pendentes.",
          "3. Rodar `python -m transacao_rfb conferir --por \"<nome>\"` depois de conferir faixas, tetos e prazos na Portaria 555 vigente (a página do gov.br pode estar desatualizada).",
          "4. Portal de Serviços da RFB (gov.br) > Solicitar serviço via processo digital > Transação Tributária > serviço da transação individual"
          + (" (simplificada: e-CAC ou Portal de Serviços)." if tri["modalidade"] == "simplificada" else "."),
          "5. Um processo por proposta; anexar **um arquivo por documento**, classificado por tipo (arquivos misturados geram rejeição). Assinar as peças com gov.br.",
          "6. Guardar o número do processo digital e anotar a data da ciência de qualquer notificação no DTE: ela inicia os prazos de 10/30 dias.", "",
          "## Arquivos a anexar (pasta 01_PARA_PROTOCOLO)", ""]
    L += [f"- {p.name}" for p in sorted(Path(caminho).parent.joinpath('01_PARA_PROTOCOLO').glob('*')) if p.suffix in ('.docx', '.xlsx', '.pdf')]
    L += ["", "## Documentos de apoio (obtidos pelo cliente/contador)", ""] + [f"- [{'x' if i['ok'] else ' '}] {i['descricao']}" + ("" if i["obrigatorio"] else " (opcional)") for i in itens]
    L += ["", "## Datas críticas", ""] + [f"- {fdata(e['data'])} — [{e['tipo']}] {e['titulo']}" for e in eventos[:15]]
    L += ["", "## Depois do protocolo", "",
          "- Indeferimento: recurso em 10 dias (modelo em 02_CONTINGENTES).",
          "- Só após o termo/DARF: protocolar as desistências (modelo em 02_CONTINGENTES). Nunca antes.",
          "- Pós-acordo: parcelas, Selic, DTE, regularidade, débitos novos em 90 dias e 5 anos de homologação de PF/BCN."]
    Path(caminho).write_text("\n".join(L) + "\n", encoding="utf-8")

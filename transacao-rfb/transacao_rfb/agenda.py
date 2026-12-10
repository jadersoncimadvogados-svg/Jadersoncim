"""Agenda dupla: prazos processuais (não suspensos, art. 13) e prazos da transação."""
import datetime as dt

from .util import pdata, prazo, fdata, add_meses

PROC = "PROCESSUAL"
TRANS = "TRANSAÇÃO"

ROTULOS = {
    "sanar_pendencia": ("Sanar pendência apontada (ciência da notificação no DTE)", "Portaria 555, art. 33, § 1º"),
    "recurso_indeferimento": ("Recurso contra indeferimento/decisão da simplificada (ciência da decisão)", "Portaria 555, arts. 34, § 1º, e 37, § 4º"),
    "revisao_capag": ("Pedido de revisão da Capag (ciência da Capag informada)", "Portaria PGFN 6.757, art. 29"),
    "recurso_capag": ("Recurso contra decisão sobre a Capag (ciência da decisão)", "Portaria PGFN 6.757, art. 34-A"),
    "pf_bcn_glosa": ("Pagar saldo glosado de PF/BCN ou recorrer (ciência da intimação)", "Portaria 555, art. 23"),
    "rescisao_sanar_ou_impugnar": ("Sanar vício ou impugnar rescisão (notificação no DTE)", "Portaria 555, art. 40, § 1º"),
    "recurso_rescisao": ("Recurso contra decisão da impugnação de rescisão (ciência)", "Portaria 555, art. 42, § 1º"),
    "debito_novo": ("Regularizar débito novo vencido após a transação (exigibilidade do débito)", "Portaria 555, art. 5º, XV"),
    "reconsideracao_autoridade": ("Reconsideração pela autoridade (recebimento do recurso)", "Portaria 555, arts. 34, § 2º, e 37, § 6º"),
}


def montar(caso, P, ref):
    ev = []
    for d in caso["debitos"]:
        pp = pdata(d.get("proximo_prazo_processual"))
        if pp:
            ev.append({"data": pp, "tipo": PROC, "titulo": f"PAF {d['processo']} — {d.get('descricao_prazo', 'prazo processual')}",
                       "base": "Decreto 70.235/72; NÃO suspenso pela proposta (Portaria 555, art. 13)",
                       "critico": not d.get("prazo_processual_atendido")})
    prot = pdata(caso.get("proposta", {}).get("data_protocolo_prevista"))
    if prot:
        ev.append({"data": prot, "tipo": TRANS, "titulo": "Protocolo previsto da proposta (manual, gov.br)", "base": "Portaria 555, art. 32 / 36", "critico": True})
        ev.append({"data": prot - dt.timedelta(days=1), "tipo": TRANS, "titulo": "Conferir parâmetros, DTE, regularidade e prazos processuais antes do protocolo", "base": "Gate do programa", "critico": True})
        ev.append({"data": prot + dt.timedelta(days=P["analise_media_dias"]), "tipo": TRANS,
                   "titulo": "Estimativa média de conclusão da análise (gov.br: ~90 dias corridos)", "base": "Estimativa, não é prazo legal", "critico": False})
    for e in caso.get("eventos", []):
        tipo = e["tipo"]
        dias = P["prazos_dias"].get(tipo)
        if dias is None:
            continue
        ini = pdata(e["data"])
        rot, base = ROTULOS.get(tipo, (tipo, ""))
        ev.append({"data": prazo(ini, dias), "tipo": TRANS, "titulo": f"{rot} — {dias} dias a partir de {fdata(ini)}", "base": base, "critico": True})
    ev.sort(key=lambda x: (x["data"], x["tipo"]))
    return ev


def _esc(s):
    chave, _, resto = s.partition(":")
    return chave + ":" + resto.replace("\\", "\\\\").replace(",", "\\,").replace(";", "\\;")


def ics(eventos, nome="Transação tributária — agenda dupla"):
    L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//transacao-rfb//PT", "CALSCALE:GREGORIAN", f"X-WR-CALNAME:{nome}"]
    for i, e in enumerate(eventos):
        d = e["data"]
        L += ["BEGIN:VEVENT", f"UID:transacao-{i}-{d:%Y%m%d}@local", f"DTSTAMP:{dt.datetime.now(dt.timezone.utc):%Y%m%dT%H%M%SZ}",
              f"DTSTART;VALUE=DATE:{d:%Y%m%d}", f"DTEND;VALUE=DATE:{d + dt.timedelta(days=1):%Y%m%d}",
              _esc(f"SUMMARY:[{e['tipo']}] {e['titulo']}"),
              _esc(f"DESCRIPTION:{e['base']} — contagem e feriados a conferir pelo advogado."),
              "BEGIN:VALARM", "TRIGGER:-P3D", "ACTION:DISPLAY", "DESCRIPTION:Prazo em 3 dias", "END:VALARM", "END:VEVENT"]
    L.append("END:VCALENDAR")
    return "\r\n".join(L) + "\r\n"


def monitor_pos_acordo(plano, inicio_pagamento, termo=None, homologacao_anos=5):
    """Calendário de parcelas e marcos pós-acordo (vencimento exato conforme o termo)."""
    y, m = map(int, inicio_pagamento.split("-"))
    rows = []
    for p in plano["parcelas"]:
        yy, mm = add_meses(y, m, p["k"] - 1)
        rows.append({"k": p["k"], "competencia": f"{yy:04d}-{mm:02d}", "valor": p["valor"]})
    marcos = []
    if termo:
        t = pdata(termo)
        marcos.append((t.replace(year=t.year + homologacao_anos), "Fim do prazo de 5 anos de homologação de PF/BCN (manter escrituração e baixa dos saldos)"))
    return rows, marcos

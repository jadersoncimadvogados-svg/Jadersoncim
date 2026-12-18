"""Simulação da Capag-E (efetiva) e relatório de revisão.

ATENÇÃO: o modelo de Capag-E abaixo é uma SIMULAÇÃO de triagem baseada na descrição pública da PGFN
('resultado operacional ajustado + PLR ajustado', 5 anos). A metodologia interna da PGFN não é pública em fórmula fechada;
o resultado serve para decidir se vale pedir revisão, nunca como valor a protocolar sem conferência pelo contador/advogado.
"""
from . import formulas, rating

def _m(x): return f"R$ {x:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")

def capag_efetiva(e: dict) -> dict:
    """PJ: resultado operacional anual (+ despesas não justificadas) x5 + PLR.
    PF: 'renda_liquida_anual' (GRE) x5 + bens (DPA); bens impenhoráveis/essenciais ficam fora (prova exigida)."""
    pf = "renda_liquida_anual" in e
    base = float(e.get("renda_liquida_anual" if pf else "resultado_operacional_anual", 0))
    glosa = 0.0 if pf else sum(d["valor"] for d in e.get("despesas", []) if not d.get("justificada", False))
    ro_ajust = base + glosa
    key = "bens" if pf else "ativos"
    plr = sum(a["valor_liquidacao_forcada"] for a in e.get(key, [])
              if not (a.get("essencial_atividade") or a.get("impenhoravel")))
    plr_ess = sum(a["valor_liquidacao_forcada"] for a in e.get(key, [])
                  if (a.get("essencial_atividade") or a.get("impenhoravel")))
    total = max(0.0, 5 * ro_ajust) + plr
    return dict(modo="PF" if pf else "PJ", resultado_operacional=base, despesas_nao_justificadas=glosa,
                ro_ajustado=ro_ajust, plr_ajustado=plr, ativos_essenciais_excluidos=plr_ess, capag_e=total)

def analisar(caso: dict) -> dict:
    p = formulas.calcular(caso["grupo"], caso["variaveis_capag_p"])
    divida = rating.divida_para_classificacao(caso)
    irr = caso.get("situacoes_irrecuperavel", [])
    e = capag_efetiva(caso["efetiva"])
    rp, re_ = rating.classificar(p["capag_p"], divida, irr), rating.classificar(e["capag_e"], divida, irr)
    alertas = []
    if e["capag_e"] >= p["capag_p"]:
        alertas.append("RISCO: a Capag-E simulada é MAIOR ou igual à Capag-P. Pedir revisão pode piorar a situação — avalie antes de protocolar.")
    if e["despesas_nao_justificadas"] > 0:
        alertas.append(f"Há {_m(e['despesas_nao_justificadas'])} em despesas sem justificativa documental; tendem a ser somadas à base pela PGFN.")
    if p["detalhe"] and caso["grupo"] in (2,) and not caso["variaveis_capag_p"].get("V6"):
        alertas.append("PJ sem receita bruta (V6/ECF): a PGFN usa débitos de DCTF (V7). Verifique entrega da ECF.")
    cont = float(caso.get("divida_contencioso_rfb", 0))
    if cont > 0:
        alertas.append(f"Contencioso administrativo na RFB ({_m(cont)}) NÃO entra na classificação (FAQ PGFN); não use como argumento de revisão — para isso o serviço é outro (revisão de débito). Alternativa: transação de pequeno valor no contencioso (Port. Norm. MF 1.584/2023, arts. 30-32: PF/ME/EPP, até 60 salários mínimos por processo, desconto até 50%, até 60 meses — só quando houver edital aberto).")
    if irr:
        alertas.append("Há situação que pode tornar o crédito irrecuperável independentemente da Capag; avaliar transação por esse caminho.")
        alertas.append("Port. PGFN 1.457/2024, art. 25 §1º: a situação precisa constar nas bases do CNPJ/CPF (Receita) até a data da proposta — cabe ao devedor providenciar o registro. §2º: baixa por liquidação voluntária, sozinha, não presume irrecuperabilidade.")
    if "falencia" in irr:
        alertas.append("FALIDO: na transação individual a Capag efetiva é o valor que seria destinado ao crédito fazendário pela ordem da legislação falimentar (art. 49, Port. 1.457/2024) — a simulação de Capag-E deste programa NÃO se aplica; exigir relatório do administrador judicial (art. 49, p.ú.).")
    alertas += p["avisos"]
    return dict(capag_p=p, capag_e=e, rating_p=rp, rating_e=re_, alertas=alertas, divida=divida)

def relatorio_md(caso: dict, a: dict, checklist: list | None, prazo: dict | None) -> str:
    L = [f"# Análise de revisão de CAPAG — {caso.get('contribuinte','(contribuinte)')}", "",
         f"Grupo PGFN: **{a['capag_p']['nome']}** | Dívida p/ classificação (PGFN + RFB definitiva): **{_m(a['divida'])}**", "",
         "## 1. Capag-P (presumida pela PGFN) — onde contestar", "",
         "| Var | Descrição | Valor | Coef. | Mult. | Usada | Contribuição |", "|---|---|---:|---:|---:|:-:|---:|"]
    for d in a["capag_p"]["detalhe"]:
        L.append(f"| {d['var']} | {d['desc']} | {_m(d['valor'])} | {d['coef']} | {d['multiplicador']}x | {'sim' if d['usada'] else 'não'} | {_m(d['contribuicao'])} |")
    L += ["", f"**Capag-P = {_m(a['capag_p']['capag_p'])}** → classificação **{a['rating_p']['rating']}** ({a['rating_p'].get('razao',0):.2f}x a dívida)", "",
          "## 2. Capag-E simulada (triagem, não é cálculo oficial)", ""]
    e = a["capag_e"]
    L += [f"- Base anual (resultado operacional PJ / renda líquida PF): {_m(e['resultado_operacional'])}",
          f"- (+) Despesas sem justificativa: {_m(e['despesas_nao_justificadas'])}",
          f"- = Resultado operacional ajustado: {_m(e['ro_ajustado'])}  (× 5 anos)",
          f"- (+) PLR ajustado (ativos não essenciais, liquidação forçada): {_m(e['plr_ajustado'])}",
          f"- Ativos essenciais retirados (exige prova de impacto na atividade): {_m(e['ativos_essenciais_excluidos'])}",
          f"- **Capag-E simulada = {_m(e['capag_e'])}** → **{a['rating_e']['rating']}** ({a['rating_e'].get('razao',0):.2f}x)", "",
          "## 3. Alertas", ""] + [f"- {x}" for x in a["alertas"]]
    if prazo: L += ["", "## 4. Prazo", "", f"- Ciência: {prazo['ciencia']} | limite (dias corridos, **conferir**): {prazo['limite_assumindo_dias_corridos']} | restam {prazo['dias_restantes']} dias"]
    if checklist:
        L += ["", "## 5. Checklist documental", "", "| Status | Documento | Base | Arquivos |", "|---|---|---|---|"]
        for c in checklist: L.append(f"| {c['status']} | {c['descricao']} | {c['base']} | {', '.join(c['arquivos']) or '—'} |")
    L += ["", "---", "_Triagem automatizada. Fórmulas Capag-P: página oficial PGFN (05/12/2025). Critério C x D e texto consolidado da Portaria 6.757/2022 não verificados — conferir antes de protocolar._"]
    return "\n".join(L)

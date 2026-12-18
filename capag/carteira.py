"""Processa várias empresas/pessoas de uma vez e prioriza o trabalho."""
import csv, json, re
from datetime import date
from pathlib import Path
from . import checklist, revisao

def carregar(origem: str) -> list:
    p = Path(origem)
    if p.is_dir():
        casos = [json.load(open(f, encoding="utf-8")) for f in sorted(p.glob("*.json"))]
    else:
        d = json.load(open(p, encoding="utf-8"))
        casos = d["casos"] if isinstance(d, dict) else d
    return casos

def processar(casos: list, saida: str, base_docs: str | None = None) -> list:
    out = Path(saida); out.mkdir(parents=True, exist_ok=True)
    linhas = []
    for i, c in enumerate(casos, 1):
        tipo = "pf" if c["grupo"] == 1 else "pj"
        nome = c.get("contribuinte", f"caso{i}")
        pasta = c.get("pasta") or (str(Path(base_docs) / c["id"]) if base_docs and c.get("id") else None)
        ck = checklist.verificar(pasta, tipo) if pasta and Path(pasta).is_dir() else None
        pz = checklist.prazo(date.fromisoformat(c["data_ciencia"])) if c.get("data_ciencia") else None
        a = revisao.analisar(c)
        faltas = sum(1 for x in ck if x["status"] == "FALTA") if ck is not None else None
        risco = any("RISCO" in x for x in a["alertas"])
        melhora = a["capag_e"]["capag_e"] < a["capag_p"]["capag_p"]
        if a["rating_p"]["rating"] == "D": rec = "REVISÃO DE CAPAG PROVAVELMENTE INÚTIL — tipo D (art. 25) independe da Capag; ver transação por esse caminho"
        elif risco: rec = "NÃO PEDIR sem análise (Capag-E ≥ Capag-P)"
        elif pz and pz["dias_restantes"] < 0: rec = "PRAZO VENCIDO — ver novo pedido/fato superveniente"
        elif faltas: rec = f"PEDIR após completar {faltas} doc(s) obrigatório(s)"
        else: rec = "PEDIR (conferir pontos pendentes)"
        slug = (c.get("id") or nome).replace("/", "-").replace(" ", "_")[:60]
        (out / f"{slug}.md").write_text(revisao.relatorio_md(c, a, ck, pz), encoding="utf-8")
        linhas.append(dict(contribuinte=nome, regime=a["capag_p"]["nome"], divida=a["divida"],
            capag_p=round(a["capag_p"]["capag_p"], 2), rating_p=a["rating_p"]["rating"],
            capag_e_simulada=round(a["capag_e"]["capag_e"], 2), rating_e=a["rating_e"]["rating"],
            dias_restantes=pz["dias_restantes"] if pz else "", docs_faltando=faltas if faltas is not None else "sem pasta",
            recomendacao=rec, relatorio=f"{slug}.md"))
    grupos = {}
    for c, l in zip(casos, linhas):
        g = c.get("grupo_economico")
        if g: grupos.setdefault(g, []).append(l)
    linhas.sort(key=lambda l: (l["dias_restantes"] if l["dias_restantes"] != "" else 9999))
    with open(out / "resumo.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=list(linhas[0].keys()), delimiter=";"); w.writeheader(); w.writerows(linhas)
    md = ["# Painel da carteira — revisão de CAPAG", "", "Ordenado por prazo (mais urgente primeiro).", "",
          "| Contribuinte | Regime | Dívida | Capag-P | P | Capag-E sim. | E | Dias | Docs faltando | Recomendação |", "|---|---|---:|---:|:-:|---:|:-:|---:|---:|---|"]
    for l in linhas:
        md.append(f"| [{l['contribuinte']}]({l['relatorio']}) | {l['regime']} | {l['divida']:,.0f} | {l['capag_p']:,.0f} | {l['rating_p']} | {l['capag_e_simulada']:,.0f} | {l['rating_e']} | {l['dias_restantes']} | {l['docs_faltando']} | {l['recomendacao']} |")
    if grupos:
        md += ["", "## Grupos econômicos (art. 21 §2º; art. 54 §3º)", "", "| Grupo | Empresas | Dívida somada | Capag-P somada | Rating P do grupo |", "|---|---|---:|---:|:-:|"]
        for g, ls in grupos.items():
            from . import rating
            d, cp = sum(x["divida"] for x in ls), sum(x["capag_p"] for x in ls)
            md.append(f"| {g} | {len(ls)} | {d:,.0f} | {cp:,.0f} | {rating.classificar(cp, d)['rating']} |")
        md += ["", "_Se o grupo for reconhecido em decisão definitiva, a PGFN usa a capacidade do grupo: revise as empresas em conjunto._"]
    md += ["", "_Triagem automatizada; Capag-E é simulação. Ver FONTES_LEGAIS.md para o que não foi verificado._"]
    (out / "resumo.md").write_text("\n".join(md), encoding="utf-8")
    from .html import md_to_html
    h = md_to_html("\n".join(md), "Painel CAPAG")
    h = re.sub(r'href="([^"]+)\.md"', r'href="\1.html"', h)
    (out / "resumo.html").write_text(h, encoding="utf-8")
    for f in out.glob("*.md"):
        if f.name != "resumo.md": (out / (f.stem + ".html")).write_text(md_to_html(f.read_text(encoding="utf-8"), f.stem), encoding="utf-8")
    return linhas

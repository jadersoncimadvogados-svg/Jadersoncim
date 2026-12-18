import argparse, json, sys
from datetime import date
from . import checklist, revisao, carteira
from .html import md_to_html

def main():
    ap = argparse.ArgumentParser(prog="capag", description="Triagem e montagem de pedido de revisão de CAPAG (PGFN)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("relatorio", help="Capag-P, Capag-E simulada, alertas e checklist")
    r.add_argument("caso"); r.add_argument("--pasta"); r.add_argument("-o", "--saida"); r.add_argument("--html", action="store_true", help="gera HTML para abrir no navegador")
    c = sub.add_parser("checklist", help="Confere pasta de documentos"); c.add_argument("pasta"); c.add_argument("--tipo", default="pj", choices=["pj", "pf"])
    k = sub.add_parser("carteira", help="Vários casos de uma vez (arquivo JSON com lista ou pasta de JSONs)")
    k.add_argument("origem"); k.add_argument("-o", "--saida", default="saida_carteira"); k.add_argument("--docs", help="pasta-base com uma subpasta por id do caso")
    a = ap.parse_args()
    if a.cmd == "carteira":
        ls = carteira.processar(carteira.carregar(a.origem), a.saida, a.docs)
        for l in ls: print(f"{l['contribuinte'][:40]:40} {l['rating_p']:>3} -> {l['rating_e']:<3} dias={l['dias_restantes']!s:>4}  {l['recomendacao']}")
        print(f"\nPainel: {a.saida}/resumo.md  |  Planilha: {a.saida}/resumo.csv")
        return
    if a.cmd == "checklist":
        for i in checklist.verificar(a.pasta, a.tipo): print(f"[{i['status']:>20}] {i['descricao']}  ({i['base']})")
        return
    caso = json.load(open(a.caso, encoding="utf-8"))
    res = revisao.analisar(caso)
    ck = checklist.verificar(a.pasta, caso.get("tipo", "pj")) if a.pasta else None
    pz = checklist.prazo(date.fromisoformat(caso["data_ciencia"])) if caso.get("data_ciencia") else None
    md = revisao.relatorio_md(caso, res, ck, pz)
    if a.html: md = md_to_html(md, caso.get("contribuinte", "CAPAG"))
    (open(a.saida, "w", encoding="utf-8").write(md) if a.saida else print(md))
main()

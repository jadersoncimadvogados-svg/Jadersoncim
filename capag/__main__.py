import argparse, json, sys
from datetime import date
from . import checklist, revisao

def main():
    ap = argparse.ArgumentParser(prog="capag", description="Triagem e montagem de pedido de revisão de CAPAG (PGFN)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("relatorio", help="Capag-P, Capag-E simulada, alertas e checklist")
    r.add_argument("caso"); r.add_argument("--pasta"); r.add_argument("-o", "--saida")
    c = sub.add_parser("checklist", help="Confere pasta de documentos"); c.add_argument("pasta"); c.add_argument("--tipo", default="pj", choices=["pj", "pf"])
    a = ap.parse_args()
    if a.cmd == "checklist":
        for i in checklist.verificar(a.pasta, a.tipo): print(f"[{i['status']:>20}] {i['descricao']}  ({i['base']})")
        return
    caso = json.load(open(a.caso, encoding="utf-8"))
    res = revisao.analisar(caso)
    ck = checklist.verificar(a.pasta, caso.get("tipo", "pj")) if a.pasta else None
    pz = checklist.prazo(date.fromisoformat(caso["data_ciencia"])) if caso.get("data_ciencia") else None
    md = revisao.relatorio_md(caso, res, ck, pz)
    (open(a.saida, "w", encoding="utf-8").write(md) if a.saida else print(md))
main()

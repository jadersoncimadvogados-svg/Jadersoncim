import argparse
import datetime as dt
import shutil
import sys
from pathlib import Path

from . import parametros, pacote, capag as cg, triagem
from .util import ler_json, brl, pdata

EXEMPLO = Path(__file__).resolve().parent.parent / "exemplos" / "caso_exemplo.json"


def _carregar(path):
    caso = ler_json(path)
    ref = pdata(caso.get("proposta", {}).get("data_protocolo_prevista")) or dt.date.today()
    return caso, parametros.carregar(ref)


def main(argv=None):
    ap = argparse.ArgumentParser(prog="transacao_rfb", description="Prepara o pacote de transação tributária individual na RFB (não protocola).")
    sub = ap.add_subparsers(dest="cmd", required=True)
    g = sub.add_parser("gerar", help="gera o pacote completo")
    g.add_argument("caso")
    g.add_argument("--saida", default=None)
    g.add_argument("--pdf", action="store_true", help="converte peças em PDF (requer LibreOffice)")
    t = sub.add_parser("triar", help="só triagem de elegibilidade")
    t.add_argument("caso")
    c = sub.add_parser("capag-p", help="simula a Capag-p pelas fórmulas publicadas")
    c.add_argument("caso")
    k = sub.add_parser("conferir", help="registra que os parâmetros foram conferidos nas normas vigentes")
    k.add_argument("--por", required=True)
    sub.add_parser("exemplo", help="copia o caso de exemplo (fictício) para o diretório atual")
    a = ap.parse_args(argv)

    if a.cmd == "conferir":
        parametros.registrar_conferencia(a.por)
        print("Conferência registrada.")
        return 0
    if a.cmd == "exemplo":
        shutil.copy(EXEMPLO, "caso.json")
        print("Criado caso.json (dados FICTÍCIOS). Edite e rode: python -m transacao_rfb gerar caso.json")
        return 0
    caso, P = _carregar(a.caso)
    if a.cmd == "triar":
        tri = triagem.triar(caso, P)
        print(f"Total: {brl(tri['total'])} | modalidade: {tri['modalidade']} ({tri['base_modalidade']})")
        for r in tri["regras"]:
            print(f"[{r['status']:<8}] {r['titulo']}: {r['detalhe']}  <{r['base']}>")
        return 1 if tri["bloqueios"] else 0
    if a.cmd == "capag-p":
        sim = caso["capag_simulacao"]
        print(f"Capag-p simulada: {brl(cg.capag_presumida(sim['grupo'], sim['variaveis'], P))}")
        return 0
    saida = a.saida or str(Path("saida") / caso.get("caso_id", "caso"))
    r = pacote.gerar(caso, P, saida, pdf=a.pdf)
    s = r["analise"]["s"]
    print(f"Pacote em: {r['saida']}")
    print(f"Modalidade: {r['analise']['tri']['modalidade']} | total {brl(r['analise']['tri']['total'])} | desconto {brl(s['desconto'])} | PF/BCN {brl(s['pf_bcn_total'])} | a parcelar {brl(s['saldo_a_parcelar'])} em {s['prazo']}x")
    print("\nALERTAS:")
    for x in r["avisos"]:
        print(" !", x)
    print("\nSTATUS:", "PRONTO PARA PROTOCOLO MANUAL" if r["pronto"] else "NÃO PRONTO")
    for p in r["pendencias"]:
        print(" -", p)
    print("\nO programa NÃO protocola: siga 00_LEIA-ME_PROTOCOLO.md (gov.br/e-CAC, manual).")
    return 0 if r["pronto"] else 2


if __name__ == "__main__":
    sys.exit(main())

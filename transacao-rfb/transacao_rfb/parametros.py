"""Tabela de parâmetros com vigência. Nenhuma regra numérica fica no código."""
import datetime as dt
from pathlib import Path

from .util import ler_json, pdata

DADOS = Path(__file__).resolve().parent.parent / "dados"
CONFERENCIA = DADOS / "conferencia.json"


class SemParametrosVigentes(Exception):
    pass


def carregar(data_ref, pasta=DADOS):
    cands = []
    for p in sorted(Path(pasta).glob("parametros_*.json")):
        j = ler_json(p)
        if pdata(j["vigencia_inicio"]) <= data_ref:
            cands.append(j)
    if not cands:
        raise SemParametrosVigentes(
            f"Não há conjunto de parâmetros vigente em {data_ref:%d/%m/%Y}. "
            "As faixas mudaram em abril e dezembro/2026; cadastre o conjunto aplicável em dados/.")
    return max(cands, key=lambda j: j["vigencia_inicio"])


def registrar_conferencia(por, data=None, arquivo=CONFERENCIA):
    import json
    data = data or dt.date.today()
    Path(arquivo).write_text(json.dumps({"conferido_em": data.isoformat(), "conferido_por": por}, ensure_ascii=False),
                             encoding="utf-8")


def status_conferencia(P, data_ref, arquivo=CONFERENCIA):
    """(ok, mensagem). Exige conferência humana dos parâmetros contra as normas, recente."""
    if not Path(arquivo).exists():
        return False, "Parâmetros nunca conferidos. Rode: python -m transacao_rfb conferir --por \"Nome\" (após conferir faixas, tetos e prazos nas normas vigentes)."
    j = ler_json(arquivo)
    d = pdata(j["conferido_em"])
    idade = (data_ref - d).days
    if idade > P["conferencia_validade_dias"] or idade < 0:
        return False, (f"Última conferência dos parâmetros: {d:%d/%m/%Y} por {j['conferido_por']} "
                       f"({idade} dias da data de referência; validade {P['conferencia_validade_dias']} dias).")
    return True, f"Parâmetros conferidos em {d:%d/%m/%Y} por {j['conferido_por']}."

import datetime as dt
import json
from pathlib import Path


def brl(v):
    s = f"{abs(v):,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return ("-" if v < 0 else "") + "R$ " + s


def pct(v, casas=2):
    return f"{v * 100:.{casas}f}%".replace(".", ",")


def pdata(s):
    if s in (None, ""):
        return None
    if isinstance(s, dt.date):
        return s
    return dt.date.fromisoformat(s)


def fdata(d):
    return d.strftime("%d/%m/%Y") if d else "—"


def prox_dia_util(d):
    while d.weekday() >= 5:
        d += dt.timedelta(days=1)
    return d


def prazo(inicio, dias):
    """Prazo em dias corridos, excluído o dia da ciência e prorrogado para o próximo dia útil.
    PREMISSA: a contagem e os feriados devem ser conferidos pelo advogado."""
    return prox_dia_util(inicio + dt.timedelta(days=dias))


def ym(s):
    y, m = s.split("-")
    return int(y), int(m)


def add_meses(y, m, n):
    t = y * 12 + (m - 1) + n
    return t // 12, t % 12 + 1


def meses_entre(a, b):
    return (b[0] - a[0]) * 12 + (b[1] - a[1])


def ler_json(p):
    return json.loads(Path(p).read_text(encoding="utf-8"))


def r2(v):
    return round(v + 0.0, 2)

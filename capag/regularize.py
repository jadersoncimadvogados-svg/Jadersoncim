"""Lê o 'Relatório de inscrições em dívida ativa da União e do FGTS' do REGULARIZE (PDF) e resume para a análise de CAPAG.

Entrada: PDF (usa `pdftotext -raw`, do pacote poppler-utils) ou o .txt já extraído com -raw.
Autoverificação: a soma das inscrições lidas precisa bater com o 'Valor total da dívida' impresso no relatório; se não bater, o resultado
traz `confere=False` e NÃO deve ser usado sem revisão manual.
"""
import re, subprocess
from datetime import date
from pathlib import Path

def _num(s): return float(s.replace(".", "").replace(",", "."))
_R = r"R\$ ([\d\.]+,\d{2})"

def texto(caminho: str) -> str:
    p = Path(caminho)
    if p.suffix.lower() == ".pdf":
        return subprocess.run(["pdftotext", "-raw", str(p), "-"], capture_output=True, text=True, check=True).stdout
    return p.read_text(encoding="utf-8")

def ler(txt: str, hoje: date | None = None) -> dict:
    hoje = hoje or date.today()
    total_impresso = None
    m = re.search(r"Valor total da dívida\*?:\s*" + _R, txt)
    if m: total_impresso = _num(m.group(1))
    marcas = list(re.finditer(r"^(\d{2} \d \d{2} \d{6}-\d{2})\s*\n(\d{2}/\d{2}/\d{4})\s*\n", txt, re.M))
    ins = []
    for k, mk in enumerate(marcas):
        blk = txt[mk.start(): marcas[k + 1].start() if k + 1 < len(marcas) else len(txt)]
        # cabeçalhos repetidos entre páginas/seções podem aparecer no fim do bloco: cortar na próxima seção
        blk = re.split(r"\n(?:Tributária|Não Tributária|Previdenciária|Simples Nacional|FGTS|Garantida|Negociada|Ativa em cobrança)[^\n]*\(\d+\)", blk)[0]
        g = lambda p: (re.search(p, blk) or [None, None])[1]
        d, mth, a = map(int, mk.group(2).split("/"))
        dt = date(a, mth, d)
        situacao = " ".join(re.findall(r"^(ATIVA EM|COBRANCA|AJUIZADA[^\n]*|ATIVA|GARANTIA|- DEPOSITO|NEGOCIADA[^\n]*|PARCELAD[^\n]*)$", blk, re.M))
        receita = g(r"Receita da dívida:\s*([^\n]+(?:\n(?!Data da extinção)[A-ZÇÃ ]{3,}(?=\n))?)")
        ins.append(dict(
            numero=mk.group(1), data=dt.isoformat(), idade_dias=(hoje - dt).days, situacao=situacao.strip(),
            valor=_num(g(r"\n" + _R + r"\s*\n(?:Informações Gerais)") or g(_R)),
            receita=(receita or "").replace("\n", " ").strip(), natureza=g(r"Natureza da inscrição:\s*([^\n]+)"),
            processo_judicial=g(r"Nº único do processo judicial:\s*([^\n]+(?:\n\d[\d\.\-]+)?)"),
            principal=_num(g(r"Principal\s*\n" + _R) or "0,00"), multa=_num(g(r"Multa\s*\n" + _R) or "0,00"),
            juros=_num(g(r"Juros de mora\s*\n" + _R) or "0,00"), encargo=_num(g(r"Encargo legal\s*\n" + _R) or "0,00")))
    soma = round(sum(i["valor"] for i in ins), 2)
    for i in ins:
        i["processo_judicial"] = re.sub(r"\s+", "", i["processo_judicial"] or "") or None
        i["simples"] = "SIMPLES" in i["receita"].upper()
        i["ajuizada"] = "AJUIZADA" in i["situacao"].upper()
        i["garantida"] = "GARANTIA" in i["situacao"].upper()
        i["mais_15_anos"] = i["idade_dias"] > 15 * 365.25
    return dict(inscricoes=ins, n=len(ins), soma=soma, total_impresso=total_impresso,
                confere=total_impresso is not None and abs(soma - total_impresso) < 0.01,
                simples=round(sum(i["valor"] for i in ins if i["simples"]), 2),
                demais=round(sum(i["valor"] for i in ins if not i["simples"]), 2),
                ajuizadas=round(sum(i["valor"] for i in ins if i["ajuizada"]), 2),
                garantidas=round(sum(i["valor"] for i in ins if i["garantida"]), 2),
                mais_15_anos=[i["numero"] for i in ins if i["mais_15_anos"]])

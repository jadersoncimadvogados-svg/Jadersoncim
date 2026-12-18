"""Converte os relatórios markdown do programa em HTML autônomo (abre direto no Chrome). Sem dependências."""
import html as _h, re

CSS = """
:root{--bg:#f6f7f9;--card:#fff;--ink:#1d2433;--mut:#5b6577;--line:#e3e6ec;--ok:#157347;--warn:#b26a00;--bad:#b42318;--acc:#1f4e8c}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 system-ui,Segoe UI,Roboto,sans-serif}
main{max-width:1100px;margin:24px auto;padding:0 16px}
article{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:24px 28px;box-shadow:0 1px 2px rgba(0,0,0,.04)}
h1{font-size:1.55rem;margin:.2em 0 .6em}h2{font-size:1.15rem;margin:1.6em 0 .5em;padding-bottom:.25em;border-bottom:2px solid var(--line);color:var(--acc)}
table{border-collapse:collapse;width:100%;margin:.6em 0;font-size:.9rem;display:block;overflow-x:auto}
th,td{border:1px solid var(--line);padding:6px 10px;text-align:left;vertical-align:top}th{background:#eef2f8;position:sticky;top:0}
tr:nth-child(even) td{background:#fafbfd}td.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
ul{padding-left:1.2em}li{margin:.3em 0}code{background:#eef2f8;padding:1px 5px;border-radius:4px}
em{color:var(--mut)}a{color:var(--acc)}
.tag{display:inline-block;padding:1px 8px;border-radius:999px;font-size:.78rem;font-weight:600;color:#fff}
.t-bad{background:var(--bad)}.t-warn{background:var(--warn)}.t-ok{background:var(--ok)}.t-mut{background:#6b7486}
li.alert-bad{border-left:4px solid var(--bad);padding-left:8px;background:#fdf2f1}li.alert-warn{border-left:4px solid var(--warn);padding-left:8px;background:#fff8ec}
@media print{body{background:#fff}article{border:0;box-shadow:none}}
"""

def _inline(s):
    s = _h.escape(s)
    s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"(?<![\*\w])_(.+?)_(?![\w])", r"<em>\1</em>", s)
    s = re.sub(r"`(.+?)`", r"<code>\1</code>", s)
    s = re.sub(r"\[(.+?)\]\((.+?)\)", r'<a href="\2" target="_blank" rel="noopener">\1</a>', s)
    for txt, cls in (("FALTA", "t-bad"), ("RISCO", "t-bad"), ("NÃO PEDIR", "t-bad"), ("INÚTIL", "t-warn"), ("PEDIR", "t-ok")):
        s = re.sub(rf"(?<![\w>]){txt}(?![\w<])", f'<span class="tag {cls}">{txt}</span>', s, count=1)
    return s

def md_to_html(md: str, titulo: str = "Revisão de CAPAG") -> str:
    out, lines, i = [], md.split("\n"), 0
    while i < len(lines):
        l = lines[i]
        if l.startswith("# "): out.append(f"<h1>{_inline(l[2:])}</h1>")
        elif l.startswith("## "): out.append(f"<h2>{_inline(l[3:])}</h2>")
        elif l.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].startswith("|"):
                rows.append([c.strip() for c in lines[i].strip().strip("|").split("|")]); i += 1
            i -= 1
            head, body = rows[0], [r for r in rows[2:]]
            t = "<table><thead><tr>" + "".join(f"<th>{_inline(c)}</th>" for c in head) + "</tr></thead><tbody>"
            for r in body:
                t += "<tr>" + "".join(f'<td class="{"num" if re.fullmatch(r"[R$ \d\.,\-x%]+", c) else ""}">{_inline(c)}</td>' for c in r) + "</tr>"
            out.append(t + "</tbody></table>")
        elif l.startswith("- "):
            items = []
            while i < len(lines) and lines[i].startswith("- "):
                t = lines[i][2:]
                cls = " class=\"alert-bad\"" if re.match(r"(RISCO|FALIDO|\*\*)", t) else (" class=\"alert-warn\"" if re.match(r"(Há|Art\.|Se o|Grupo|Contencioso|Critérios)", t) else "")
                items.append(f"<li{cls}>{_inline(t)}</li>"); i += 1
            i -= 1
            out.append("<ul>" + "".join(items) + "</ul>")
        elif l.strip() and l.strip() != "---": out.append(f"<p>{_inline(l)}</p>")
        i += 1
    return f'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{_h.escape(titulo)}</title><style>{CSS}</style></head><body><main><article>{"".join(out)}</article></main></body></html>'

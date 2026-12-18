"""Gera app/capag_app.html (arquivo único, abre direto no Chrome). Requer: npm i pdfjs-dist@3.11.174 pdf-lib  (no diretório indicado por NODE_MODULES)."""
import os, pathlib, sys
here = pathlib.Path(__file__).parent; src = here / "src"
nm = pathlib.Path(os.environ.get("NODE_MODULES", "node_modules"))
lib = {"PDFJS": nm/"pdfjs-dist/legacy/build/pdf.min.js", "PDFWORKER": nm/"pdfjs-dist/legacy/build/pdf.worker.min.js", "PDFLIB": nm/"pdf-lib/dist/pdf-lib.min.js"}
html = (src/"template.html").read_text(encoding="utf-8")
def put(tag, txt): 
    global html; html = html.replace(f"/*{tag}*/", txt.replace("</script", "<\\/script").replace("</style", "<\\/style"))
put("CSS", (src/"style.css").read_text())
for k, p in lib.items(): put(k, p.read_text(encoding="utf-8"))
for k, f in {"CORE": "core.js", "TIMBRE": "timbre.js", "DOCS": "docs.js", "APP": "app.js"}.items(): put(k, (src/f).read_text(encoding="utf-8"))
out = here/"capag_app.html"; out.write_text(html, encoding="utf-8"); print(out, len(html)//1024, "KB")

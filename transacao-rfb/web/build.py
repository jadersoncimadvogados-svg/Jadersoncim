"""Gera transacao_rfb.html (arquivo único, abre no Chrome) a partir do template + parâmetros + exemplo."""
import json
from pathlib import Path

raiz = Path(__file__).resolve().parent.parent
t = (Path(__file__).parent / "app.template.html").read_text(encoding="utf-8")
P = json.loads(sorted((raiz / "dados").glob("parametros_*.json"))[-1].read_text(encoding="utf-8"))
ex = json.loads((raiz / "exemplos" / "caso_exemplo.json").read_text(encoding="utf-8"))
import base64
imp = (Path(__file__).parent / "importar.js").read_text(encoding="utf-8")
v = Path(__file__).parent / "vendor"
pdfjs = (v / "pdf.min.js").read_text(encoding="utf-8")
assert "</script" not in pdfjs.lower()
worker = base64.b64encode((v / "pdf.worker.min.js").read_bytes()).decode()
imp = pdfjs + "\n/* pdf.js (Apache-2.0, Mozilla) embutido para ler PDF offline; licença em web/vendor/LICENSE */\nconst PDF_WORKER_B64=\"" + worker + "\";\n" + imp
out = t.replace("__IMPORTAR_JS__", imp).replace("__PARAMS__", json.dumps(P, ensure_ascii=False)).replace("__EXEMPLO__", json.dumps(ex, ensure_ascii=False))
(raiz / "transacao_rfb.html").write_text(out, encoding="utf-8")
print("ok", raiz / "transacao_rfb.html")

"""Bundle the pages into the Worker: python build.py -> dist/worker.js
Pages + shared UI kit are gzipped and base64-inlined (keeps the upload small);
the Worker decompresses them once per isolate."""
import base64
import gzip
import json
from pathlib import Path

here = Path(__file__).parent
shared = here.parent / "_shared"
bundle = {"css": (shared / "dworld.css").read_text(encoding="utf-8"), "js": (shared / "dworld.js").read_text(encoding="utf-8")}
bundle["cases"] = json.loads((here / "pages" / "cases.json").read_text(encoding="utf-8"))
for key, page in (("hub", "hub.html"), ("book", "book.html"), ("wake", "wake.html"), ("case", "case.html")):
    body = (here / "pages" / page).read_text(encoding="utf-8")
    body = body.replace("<!--KIT-->", '<link rel="stylesheet" href="/__dw/kit.css">').replace("<!--KITJS-->", '<script src="/__dw/kit.js"></script>')
    bundle[key] = "\n".join(l.strip() for l in body.splitlines() if l.strip())
gz = base64.b64encode(gzip.compress(json.dumps(bundle, ensure_ascii=False).encode(), 9, mtime=0)).decode()
src = (here / "src" / "worker.js").read_text(encoding="utf-8").replace('"__PAGES_GZ__"', json.dumps(gz))
(here / "dist").mkdir(exist_ok=True)
(here / "dist" / "worker.js").write_text(src, encoding="utf-8")
print("dist/worker.js", len(src), "bytes")

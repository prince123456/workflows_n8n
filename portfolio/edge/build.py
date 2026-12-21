"""Inline the HTML pages into the Worker: python build.py -> dist/worker.js"""
import json
from pathlib import Path

here = Path(__file__).parent
shared = here.parent / "_shared"
css = (shared / "dworld.css").read_text(encoding="utf-8")
js = (shared / "dworld.js").read_text(encoding="utf-8")
src = (here / "src" / "worker.js").read_text(encoding="utf-8")
for key, page in (("__HUB_HTML__", "hub.html"), ("__BOOK_HTML__", "book.html"), ("__WAKE_HTML__", "wake.html")):
    body = (here / "pages" / page).read_text(encoding="utf-8")
    body = body.replace("<!--KIT-->", f"<style>{css}</style>").replace("<!--KITJS-->", f"<script>{js}</script>")
    src = src.replace(f'"{key}"', json.dumps(body, ensure_ascii=False))
(here / "dist").mkdir(exist_ok=True)
(here / "dist" / "worker.js").write_text(src, encoding="utf-8")
print("dist/worker.js", len(src), "bytes")

"""Invoice extraction API + web UI.

POST /extract        {"text": "..."}             raw OCR / PDF text
POST /extract-file   multipart file (.pdf .txt)   text-layer PDFs
GET  /test-invoice   a freshly generated invoice in a layout the model never trained on
"""
from __future__ import annotations

import io
import random
import time
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .model import MODEL_PATH, extract, load, load_model, save, train

app = FastAPI(title="Invoice Extraction", version="2.0.0")
STATIC = Path(__file__).resolve().parents[1] / "static"
app.mount("/static", StaticFiles(directory=STATIC), name="static")

if MODEL_PATH.exists():
    models = load_model()
else:  # first run: train from the bundled dataset (a few seconds on CPU)
    models = train([d for d in load() if d["layout"] <= 5])
    save(models)

stats = {"documents": 0, "straight_through": 0}


class Doc(BaseModel):
    text: str = Field(..., min_length=20, max_length=50_000)


def run(text: str) -> dict:
    t0 = time.perf_counter()
    ex = extract(models, text)
    stats["documents"] += 1
    stats["straight_through"] += not ex.needs_review
    return {"fields": ex.fields, "confidence": ex.confidence, "checks": ex.checks, "evidence": ex.evidence,
            "route": "review" if ex.needs_review else "post_to_accounting", "reasons": ex.reasons,
            "ms": round((time.perf_counter() - t0) * 1000, 1), "text": text}


@app.get("/", include_in_schema=False)
def page():
    return FileResponse(STATIC / "index.html")


@app.get("/health")
def health():
    return {"ok": True, **stats}


@app.post("/extract")
def run_text(doc: Doc):
    return run(doc.text)


@app.post("/extract-file")
async def run_file(file: UploadFile = File(...)):
    data = await file.read(5_000_001)
    if len(data) > 5_000_000:
        raise HTTPException(413, "File is larger than 5 MB")
    name = (file.filename or "").lower()
    if name.endswith(".pdf"):
        from pypdf import PdfReader
        try:
            text = "\n".join((p.extract_text(extraction_mode="layout") or "") for p in PdfReader(io.BytesIO(data)).pages[:5])
        except Exception as e:
            raise HTTPException(422, f"Couldn't read that PDF ({type(e).__name__})")
    elif name.endswith(".txt"):
        text = data.decode("utf-8", "replace")
    else:
        raise HTTPException(415, "Upload a PDF or .txt invoice")
    text = "\n".join(l.rstrip() for l in text.splitlines() if l.strip())
    if len(text) < 20:
        raise HTTPException(422, "No text layer found. This looks like a scan; it needs OCR first.")
    return run(text)


@app.get("/test-invoice")
def test_invoice():
    from scripts import make_invoices as gen
    random.seed()
    inv = gen.invoice(random.choice([6, 7]))  # layouts 6-7 were never used for training
    return {"text": inv["text"], "truth": inv["labels"]}

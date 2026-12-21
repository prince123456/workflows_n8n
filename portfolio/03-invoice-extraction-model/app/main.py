"""Invoice extraction API. POST raw OCR text, get structured JSON back.

Invoices that pass every check can be posted straight to accounting
(Tally / Zoho Books); the rest land in a review queue.
"""
from __future__ import annotations

from fastapi import FastAPI
from pydantic import BaseModel

from .model import MODEL_PATH, extract, load, load_model, save, train

app = FastAPI(title="Invoice Extraction", version="1.0.0")
if MODEL_PATH.exists():
    models = load_model()
else:  # first run: train from the bundled dataset (a few seconds on CPU)
    models = train([d for d in load() if d["layout"] <= 5])
    save(models)


class Doc(BaseModel):
    text: str


@app.post("/extract")
def run(doc: Doc):
    ex = extract(models, doc.text)
    return {"fields": ex.fields, "confidence": ex.confidence, "checks": ex.checks,
            "route": "review" if ex.needs_review else "post_to_accounting", "reasons": ex.reasons}

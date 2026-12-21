"""Train, save and run the invoice field extractor."""
from __future__ import annotations

import json
import pickle
from dataclasses import dataclass, field
from pathlib import Path

from sklearn.feature_extraction import DictVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline

from .extract import candidates, features, find_gstin

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "invoices.jsonl"
MODEL_PATH = ROOT / "model.pkl"
FIELDS = {"amount": ["total", "subtotal", "tax"], "date": ["invoice_date"], "id": ["invoice_no"]}
REVIEW_BELOW = 0.6  # per-field confidence under which a human checks the invoice


def load(path: Path = DATA) -> list[dict]:
    return [json.loads(l) for l in path.read_text(encoding="utf-8").splitlines() if l.strip()]


def label_for(c, labels: dict) -> str:
    if c.kind == "amount":
        if " x " in c.left:
            return "other"
        for f in ("total", "subtotal", "tax"):
            if abs(c.value - labels[f]) < 0.01:
                return f
    elif c.kind == "date" and c.value == labels["invoice_date"]:
        return "invoice_date"
    elif c.kind == "id" and c.value == labels["invoice_no"]:
        return "invoice_no"
    return "other"


def train(docs: list[dict]) -> dict[str, Pipeline]:
    models = {}
    for kind in FIELDS:
        X, y = [], []
        for d in docs:
            cands = candidates(d["text"])
            for c in cands:
                if c.kind == kind:
                    X.append(features(c, cands))
                    y.append(label_for(c, d["labels"]))
        models[kind] = Pipeline([("vec", DictVectorizer()), ("clf", LogisticRegression(max_iter=3000, C=2.0))]).fit(X, y)
    return models


@dataclass
class Extraction:
    fields: dict
    confidence: dict
    checks: dict = field(default_factory=dict)
    evidence: dict = field(default_factory=dict)   # field -> {"line": n, "raw": text} for highlighting
    needs_review: bool = False
    reasons: list[str] = field(default_factory=list)


def extract(models: dict[str, Pipeline], text: str) -> Extraction:
    cands = candidates(text)
    out, conf, ev = {}, {}, {}
    for kind, names in FIELDS.items():
        pool = [c for c in cands if c.kind == kind]
        if not pool:
            for n in names:
                out[n], conf[n] = None, 0.0
            continue
        pipe = models[kind]
        proba = pipe.predict_proba([features(c, cands) for c in pool])
        classes = list(pipe.classes_)
        for n in names:
            if n not in classes:
                out[n], conf[n] = None, 0.0
                continue
            col = proba[:, classes.index(n)]
            best = int(col.argmax())
            out[n], conf[n] = pool[best].value, round(float(col[best]), 3)
            ev[n] = {"line": pool[best].line_no, "raw": pool[best].raw}

    gstin, ok = find_gstin(text)
    out["vendor_gstin"], conf["vendor_gstin"] = gstin, 1.0 if ok else 0.0

    ex = Extraction(out, conf, evidence=ev)
    if gstin:
        for i, line in enumerate(text.splitlines()):
            if "buyer" not in line.lower() and gstin[:2] in line and "gstin" in line.lower():
                m = __import__("re").search(r"[0-9A-Za-z]{15}", line.split(":", 1)[-1])
                ev["vendor_gstin"] = {"line": i, "raw": m.group(0) if m else gstin}
                break
    if None not in (out["subtotal"], out["tax"], out["total"]):
        ex.checks["arithmetic"] = abs(out["subtotal"] + out["tax"] - out["total"]) < 0.05
    else:
        ex.checks["arithmetic"] = False
    ex.checks["gstin_checksum"] = ok
    for k, v in ex.checks.items():
        if not v:
            ex.reasons.append(f"check failed: {k}")
    for k, v in conf.items():
        if v < REVIEW_BELOW:
            ex.reasons.append(f"low confidence: {k} ({v})")
    ex.needs_review = bool(ex.reasons)
    return ex


def save(models, path: Path = MODEL_PATH) -> None:
    path.write_bytes(pickle.dumps(models))


def load_model(path: Path = MODEL_PATH):
    return pickle.loads(path.read_bytes())

"""Brand Voice Studio: the data and evaluation half of an LLM fine-tune, live.

POST /score            check one reply against a brand rulebook
POST /curate           upload a helpdesk export (CSV / JSONL) -> cleaned, split SFT dataset
GET  /download/{id}/{split}.jsonl
GET  /config           QLoRA config for a chosen base model

Uploaded files are processed in memory; results are kept for 30 minutes so
they can be downloaded, then discarded.
"""
from __future__ import annotations

import csv
import io
import json
import re
import time
import uuid
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from scripts.prepare_data import dedupe, scrub, split_by_customer
from scripts.rulebook import Rulebook

app = FastAPI(title="Brand Voice Studio", version="1.0.0")
STATIC = Path(__file__).resolve().parents[1] / "static"
app.mount("/static", StaticFiles(directory=STATIC), name="static")
results: dict[str, dict] = {}
TTL = 1800

ALIASES = {
    "customer": ["customer_message", "customer", "question", "query", "message", "user", "input", "customer_text"],
    "agent": ["agent_reply", "agent", "reply", "answer", "response", "output", "agent_text"],
    "name": ["customer_name", "name", "first_name"],
    "customer_id": ["customer_id", "user_id", "email", "phone", "contact"],
    "csat": ["csat", "rating", "score", "satisfaction"],
}

MODELS = {
    "Qwen/Qwen2.5-1.5B-Instruct": (1.5, "free Colab T4 (16 GB)"),
    "Qwen/Qwen2.5-7B-Instruct": (7.6, "one 24 GB GPU (L4 / A10G / RTX 4090)"),
    "meta-llama/Llama-3.1-8B-Instruct": (8.0, "one 24 GB GPU (L4 / A10G / RTX 4090)"),
    "google/gemma-2-9b-it": (9.2, "one 24 GB GPU, batch size 2"),
}


class Score(BaseModel):
    reply: str = Field(..., min_length=1, max_length=5000)
    customer_name: str | None = None
    rules: dict | None = None


def _sweep():
    now = time.time()
    for k in [k for k, v in results.items() if now - v["at"] > TTL]:
        results.pop(k, None)


def _pick(row: dict, key: str) -> str:
    lower = {k.lower().strip(): v for k, v in row.items() if k}
    for a in ALIASES[key]:
        if a in lower and lower[a] not in (None, ""):
            return str(lower[a]).strip()
    return ""


def parse_export(name: str, data: bytes) -> list[dict]:
    text = data.decode("utf-8-sig", "replace")
    rows: list[dict] = []
    if name.endswith(".jsonl") or name.endswith(".json"):
        for line in text.splitlines():
            if not line.strip():
                continue
            try:
                r = json.loads(line)
            except json.JSONDecodeError:
                continue
            if "messages" in r and isinstance(r["messages"], list) and len(r["messages"]) >= 2:
                cust = next((m for m in r["messages"] if m.get("role") in ("customer", "user")), {})
                agent = next((m for m in r["messages"] if m.get("role") in ("agent", "assistant")), {})
                rows.append({"customer": cust.get("text") or cust.get("content", ""), "agent": agent.get("text") or agent.get("content", ""),
                             "name": cust.get("name", ""), "customer_id": str(r.get("customer_id", "")), "csat": r.get("csat")})
            else:
                rows.append({k: _pick(r, k) for k in ALIASES})
    elif name.endswith(".csv"):
        for r in csv.DictReader(io.StringIO(text)):
            rows.append({k: _pick(r, k) for k in ALIASES})
    else:
        raise HTTPException(415, "Upload a .csv or .jsonl export")
    return [r for r in rows if r.get("customer") and r.get("agent")]


@app.get("/", include_in_schema=False)
def page():
    return FileResponse(STATIC / "index.html")


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/score")
def score(body: Score):
    rb = Rulebook.from_dict(body.rules)
    checks = rb.check(body.reply, body.customer_name)
    return {"checks": checks, "score": sum(c["pass"] for c in checks) / len(checks), "pass": all(c["pass"] for c in checks)}


@app.post("/curate")
async def curate(file: UploadFile = File(...), rules: str = Form("{}"), min_csat: int = Form(4),
                 system_prompt: str = Form("You are a helpful, on-brand customer support assistant.")):
    _sweep()
    data = await file.read(10_000_001)
    if len(data) > 10_000_000:
        raise HTTPException(413, "File is larger than 10 MB")
    rows = parse_export((file.filename or "").lower(), data)[:20000]
    if not rows:
        raise HTTPException(422, "No rows with both a customer message and an agent reply. "
                                 "Use columns like customer_message, agent_reply, customer_name, customer_id, csat.")
    try:
        rb = Rulebook.from_dict(json.loads(rules or "{}"))
    except (json.JSONDecodeError, ValueError):
        raise HTTPException(422, "rules must be JSON")

    convs = [{"conversation_id": str(i), "customer_id": r["customer_id"] or f"row{i}",
              "messages": [{"role": "customer", "text": r["customer"], "name": r["name"]}, {"role": "agent", "text": r["agent"]}],
              "csat": r["csat"]} for i, r in enumerate(rows)]
    funnel = {"rows": len(convs)}
    convs = dedupe(convs)
    funnel["after_dedupe"] = len(convs)
    pii = sum(scrub(c["messages"][0]["text"]) != c["messages"][0]["text"] or scrub(c["messages"][1]["text"]) != c["messages"][1]["text"]
              for c in convs)

    failures: dict[str, int] = {}
    kept, rejected = [], []
    has_csat = any(str(c["csat"]).strip() not in ("", "None") for c in convs)
    for c in convs:
        checks = rb.check(c["messages"][1]["text"], c["messages"][0]["name"] or None)
        bad = [x["rule"] for x in checks if not x["pass"]]
        try:
            low_csat = has_csat and float(c["csat"]) < min_csat
        except (TypeError, ValueError):
            low_csat = has_csat
        if low_csat:
            bad.append(f"CSAT below {min_csat}")
        for b in bad:
            failures[b] = failures.get(b, 0) + 1
        (rejected if bad else kept).append((c, bad))
    funnel["passed_rules"] = len(kept)

    examples = [{"messages": [
        {"role": "system", "content": system_prompt[:1000]},
        {"role": "user", "content": (f"Customer name: {c['messages'][0]['name']}\n" if c["messages"][0]["name"] else "") + scrub(c["messages"][0]["text"])},
        {"role": "assistant", "content": scrub(c["messages"][1]["text"])}],
        "meta": {"customer_id": c["customer_id"]}} for c, _ in kept]
    train, val = split_by_customer(examples) if len(examples) >= 5 else (examples, [])
    funnel["train"], funnel["validation"] = len(train), len(val)

    rid = uuid.uuid4().hex
    results[rid] = {"at": time.time(), "train": train, "validation": val}
    return {"id": rid, "funnel": funnel, "pii_rows_scrubbed": pii, "csat_used": has_csat,
            "rejections": sorted(failures.items(), key=lambda x: -x[1]),
            "preview_kept": [e["messages"][1:] for e in examples[:3]],
            "preview_rejected": [{"reply": scrub(c["messages"][1]["text"])[:300], "why": why} for c, why in rejected[:4]]}


@app.get("/download/{rid}/{split}.jsonl")
def download(rid: str, split: str):
    r = results.get(rid)
    if not r or split not in ("train", "validation"):
        raise HTTPException(404, "Result expired or not found; run the curation again")
    body = "\n".join(json.dumps({"messages": e["messages"]}, ensure_ascii=False) for e in r[split]) + "\n"
    return PlainTextResponse(body, media_type="application/jsonl",
                             headers={"Content-Disposition": f'attachment; filename="{split}.jsonl"'})


@app.get("/config")
def config(model: str = "Qwen/Qwen2.5-1.5B-Instruct", epochs: int = 3):
    if model not in MODELS:
        raise HTTPException(404, "unknown model")
    params, gpu = MODELS[model]
    vram = round(params * 0.55 + 3.5, 1)  # 4-bit weights + LoRA adapters, activations, optimizer (rule of thumb)
    yaml = (f"base_model: {model}\ntrain_file: data/train.jsonl\nval_file: data/validation.jsonl\n"
            f"output_dir: outputs/brand-lora\nload_in_4bit: true\nlora_r: 16\nlora_alpha: 32\nlora_dropout: 0.05\n"
            f"target_modules: [q_proj, k_proj, v_proj, o_proj, gate_proj, up_proj, down_proj]\n"
            f"epochs: {max(1, min(epochs, 10))}\nlearning_rate: 2.0e-4\nbatch_size: 4\ngrad_accum: 4\n"
            f"max_seq_length: 512\neval_steps: 25\nseed: 42\n")
    return {"yaml": yaml, "approx_vram_gb": vram, "gpu": gpu, "models": list(MODELS)}


@app.get("/template.csv")
def template():
    return PlainTextResponse("customer_id,customer_name,customer_message,agent_reply,csat\n", media_type="text/csv",
                             headers={"Content-Disposition": 'attachment; filename="helpdesk-export-template.csv"'})

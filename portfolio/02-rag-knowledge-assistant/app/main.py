"""Knowledge assistant API + web UI.

The shared knowledge base is Dworld's own published content. Each visitor
also gets a private workspace (keyed by a random id kept in their browser)
where they can upload documents and mark them "team only" to see
permission-aware retrieval at work. Workspaces live in memory, expire after
two hours and are capped in size: nothing a visitor uploads is shared.

POST /ask            {"question", "workspace", "role": "visitor" | "team"}
POST /upload         multipart: workspace, access, file (.md .txt .pdf)
GET  /documents      ?workspace=
DELETE /documents    ?workspace=&doc=
"""
from __future__ import annotations

import io
import re
import time
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .answer import answer
from .ingest import Chunk, chunk_text, load_corpus
from .retrieval import HybridRetriever

app = FastAPI(title="Dworld Knowledge Assistant", version="2.0.0")
STATIC = Path(__file__).resolve().parents[1] / "static"
app.mount("/static", StaticFiles(directory=STATIC), name="static")

BASE = load_corpus()
base_retriever = HybridRetriever(BASE)

MAX_FILE = 2_000_000          # bytes per upload
MAX_DOCS = 8                  # documents per workspace
TTL = 2 * 3600                # seconds of inactivity before a workspace is deleted
MAX_WORKSPACES = 300
workspaces: dict[str, dict] = {}   # id -> {"chunks": [...], "seen": ts, "retriever": HybridRetriever | None}


def _sweep() -> None:
    now = time.time()
    for k in [k for k, w in workspaces.items() if now - w["seen"] > TTL]:
        workspaces.pop(k, None)


def _ws(wid: str | None, create: bool = False) -> dict | None:
    if not wid or not re.fullmatch(r"[A-Za-z0-9-]{8,64}", wid):
        return None
    _sweep()
    w = workspaces.get(wid)
    if w is None and create:
        if len(workspaces) >= MAX_WORKSPACES:
            raise HTTPException(503, "Too many active workspaces, please try again later")
        w = workspaces[wid] = {"chunks": [], "seen": time.time(), "retriever": None}
    if w:
        w["seen"] = time.time()
    return w


def retriever_for(wid: str | None) -> HybridRetriever:
    w = _ws(wid)
    if not w or not w["chunks"]:
        return base_retriever
    if w["retriever"] is None:
        w["retriever"] = HybridRetriever(BASE + w["chunks"])
    return w["retriever"]


class Ask(BaseModel):
    question: str = Field(..., min_length=2, max_length=500)
    workspace: str | None = None
    role: str = "visitor"
    roles: list[str] = []   # kept for API compatibility


@app.get("/", include_in_schema=False)
def page():
    return FileResponse(STATIC / "index.html")


@app.get("/health")
def health():
    return {"ok": True, "chunks": len(BASE), "workspaces": len(workspaces)}


@app.post("/ask")
def ask(body: Ask):
    roles = set(body.roles) | ({"team"} if body.role == "team" else set())
    t0 = time.perf_counter()
    a = answer(retriever_for(body.workspace), body.question, roles)
    return {"answer": a.text, "citations": a.citations, "answered": a.answered, "notes": a.notes,
            "sources": a.sources, "ms": round((time.perf_counter() - t0) * 1000, 1)}


def _extract(name: str, data: bytes) -> str:
    if name.lower().endswith(".pdf"):
        from pypdf import PdfReader
        try:
            reader = PdfReader(io.BytesIO(data))
            pages = [p.extract_text() or "" for p in reader.pages[:60]]
        except Exception as e:  # corrupt / encrypted PDFs
            raise HTTPException(422, f"Couldn't read that PDF ({type(e).__name__})")
        return "\n\n".join(pages)
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError:
        return data.decode("latin-1")


@app.post("/upload")
async def upload(workspace: str = Form(...), access: str = Form("all"), file: UploadFile = File(...)):
    name = re.sub(r"[^\w.\- ]", "_", file.filename or "document.txt")[:80]
    if not name.lower().endswith((".md", ".txt", ".pdf")):
        raise HTTPException(415, "Upload a .pdf, .md or .txt file")
    data = await file.read(MAX_FILE + 1)
    if len(data) > MAX_FILE:
        raise HTTPException(413, "File is larger than 2 MB")
    w = _ws(workspace, create=True)
    if w is None:
        raise HTTPException(400, "invalid workspace id")
    docs = {c.doc for c in w["chunks"]}
    if name not in docs and len(docs) >= MAX_DOCS:
        raise HTTPException(409, f"Workspace already has {MAX_DOCS} documents; remove one first")
    text = _extract(name, data).strip()
    if len(text) < 40:
        raise HTTPException(422, "No readable text found (scanned PDFs need OCR)")
    new = chunk_text(name, text, "team" if access == "team" else "all")
    w["chunks"] = [c for c in w["chunks"] if c.doc != name] + new
    w["retriever"] = None
    return {"doc": name, "chunks": len(new), "characters": len(text), "access": new[0].access}


@app.get("/documents")
def documents(workspace: str | None = None):
    base = sorted({(c.doc, c.title, c.source) for c in BASE})
    w = _ws(workspace)
    mine: dict[str, dict] = {}
    for c in (w["chunks"] if w else []):
        d = mine.setdefault(c.doc, {"doc": c.doc, "access": c.access, "chunks": 0})
        d["chunks"] += 1
    return {"knowledge_base": [{"doc": d, "title": t, "url": u} for d, t, u in base], "workspace": list(mine.values())}


@app.delete("/documents")
def delete_document(workspace: str, doc: str):
    w = _ws(workspace)
    if not w:
        raise HTTPException(404, "workspace not found")
    w["chunks"] = [c for c in w["chunks"] if c.doc != doc]
    w["retriever"] = None
    return {"deleted": doc}

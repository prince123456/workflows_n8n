"""Knowledge assistant API.

POST /ask   {"question": "...", "roles": ["hr"]}
In production `roles` comes from the verified SSO token, never from the client.
"""
from __future__ import annotations

from fastapi import FastAPI
from pydantic import BaseModel

from .answer import answer
from .ingest import load_corpus
from .retrieval import HybridRetriever

app = FastAPI(title="Company Knowledge Assistant", version="1.0.0")
retriever = HybridRetriever(load_corpus())


class Ask(BaseModel):
    question: str
    roles: list[str] = []


@app.post("/ask")
def ask(body: Ask):
    a = answer(retriever, body.question, set(body.roles))
    return {"answer": a.text, "citations": a.citations, "answered": a.answered, "notes": a.notes}


@app.get("/health")
def health():
    return {"ok": True, "chunks": len(retriever.chunks)}

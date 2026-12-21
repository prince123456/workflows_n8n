"""Retrieval + answer evaluation.

Metrics:
  hit@1 / hit@4  the right document is ranked 1st / in the top 4
  MRR            mean reciprocal rank of the right document
  answer         answer contains the required fact (e.g. "30 days")
  refusal        unanswerable or forbidden questions get "not found"
  bm25-only vs hybrid, to show what fusion adds.

    python -m scripts.evaluate
"""
import json
from pathlib import Path

import numpy as np

from app.answer import answer
from app.ingest import load_corpus
from app.retrieval import HybridRetriever, tokenize

ROOT = Path(__file__).resolve().parents[1]
cases = [json.loads(l) for l in (ROOT / "tests" / "fixtures" / "eval.jsonl").read_text().splitlines() if l.strip()]
chunks = load_corpus(ROOT / "tests" / "fixtures" / "docs")
r = HybridRetriever(chunks)


def ranks(use_hybrid: bool):
    out = []
    for c in cases:
        if not c["doc"]:
            continue
        roles = set(c.get("roles", []))
        if use_hybrid:
            docs = [ch.doc for ch, _, _ in r.search(c["q"], roles, k=4)]
        else:
            allowed = np.array([ch.access == "all" or ch.access in roles for ch in chunks])
            s = np.where(allowed, r.bm25.scores(tokenize(c["q"])), -np.inf)
            docs = [chunks[i].doc for i in np.argsort(-s)[:4]]
        out.append(docs.index(c["doc"]) + 1 if c["doc"] in docs else None)
    return out


for name, hyb in (("bm25 only", False), ("hybrid   ", True)):
    rk = ranks(hyb)
    n = len(rk)
    print(f"{name}  hit@1 {sum(x == 1 for x in rk)}/{n}  hit@4 {sum(x is not None for x in rk)}/{n}  "
          f"MRR {sum(1 / x for x in rk if x) / n:.3f}")

ok_ans = ok_ref = n_ans = n_ref = 0
for c in cases:
    a = answer(r, c["q"], set(c.get("roles", [])))
    if c["doc"]:
        n_ans += 1
        good = a.answered and c["must"].lower() in a.text.lower()
        ok_ans += good
        if not good:
            print(f"  MISS  {c['q']}  ->  {a.text[:90]}")
    else:
        n_ref += 1
        ok_ref += not a.answered
        if a.answered:
            print(f"  SHOULD REFUSE  {c['q']}  ->  {a.text[:90]}")
print(f"answers correct {ok_ans}/{n_ans}   correct refusals {ok_ref}/{n_ref}")

# 02 · Company Knowledge Assistant (RAG)

> **Live:** [rag.dworld.store](https://rag.dworld.store) · **Case study:** [portfolio.dworld.store/p/rag-knowledge-assistant](https://portfolio.dworld.store/p/rag-knowledge-assistant)
>
> The live assistant answers from Dworld's real published content (built on every deploy by `scripts/build_dworld_kb.py` from the website, privacy policy and these case studies). Visitors can upload their own PDF/Markdown/text into a private, auto-expiring workspace and mark files team-only. The versioned retail policies in `tests/fixtures/` are the retrieval benchmark.

**Service:** RAG systems · **Stack:** Python, FastAPI, BM25 + dense vectors, Reciprocal Rank Fusion, optional LLM

## The business problem

A retailer's support and HR teams answer the same policy questions all day. The answers live in PDFs and wikis that contradict each other (last year's refund policy is still on the drive), and some documents (HR, salaries) must never reach customers or junior staff. A generic "chat with your PDFs" demo fails on all three counts: it quotes outdated policy, leaks restricted documents, and invents answers when the document doesn't cover the question.

## The hard parts

| Challenge | How this build handles it |
|---|---|
| **Conflicting document versions** | Documents carry `version` and `effective` dates. Older versions are flagged as superseded, ranked down and dropped from answers when a current version matches. They stay searchable for audits. |
| **Permission-aware retrieval** | Each document has an access level. Filtering happens *before* ranking, so restricted text can't reach the prompt, the answer or the citations. |
| **Hallucinated answers** | The assistant refuses when the best passage covers too little of the question. Words the corpus has never seen ("bitcoin", "Dubai") count heavily against answering. |
| **Hallucinated citations** | In LLM mode, every `[n]` citation is checked against the sources actually supplied. An uncited answer or a made-up source number is thrown away. |
| **Exact terms vs paraphrases** | Hybrid retrieval: BM25 catches exact words, numbers and product names; dense vectors catch paraphrases; Reciprocal Rank Fusion merges them without score calibration. |
| **"Is it actually good?"** | An evaluation set measures retrieval (hit@k, MRR), answer correctness and correct refusals, including a "customer asks HR question" case. |

## Architecture

```mermaid
flowchart LR
  D[Markdown / PDF docs + front-matter] --> C[Heading-aware chunker]
  C --> V[Version resolver: mark superseded]
  V --> B[BM25 index]
  V --> E[Dense vector index]
  Q[Question + user roles] --> F[ACL filter]
  F --> B & E
  B & E --> R[RRF fusion + superseded penalty]
  R --> G{Enough evidence?}
  G -- no --> N[Refuse + flag gap]
  G -- yes --> A[Answer with citations]
  A --> X[Citation validator]
```

## Results (`python -m scripts.evaluate`, 22 questions)

| | hit@1 | hit@4 | MRR |
|---|---|---|---|
| BM25 only | 15/18 | 18/18 | 0.894 |
| **Hybrid (BM25 + dense, RRF, coverage rerank)** | **18/18** | **18/18** | **1.000** |

- Answers containing the required fact: **17/18**
- Correct refusals (out-of-scope questions, and a customer asking an HR-only question): **4/4**
- Known miss: "Can I return something after three weeks?" requires understanding that three weeks is within 30 days. Lexical vectors can't do that; a real embedding model plus the LLM tier can. This is the kind of gap the eval set exists to surface.

The eval set is small and was used to tune the refusal threshold, so treat these as a regression baseline, not a benchmark. A client project grows it from real user questions every week.

## Run it

```bash
pip install -r requirements.txt
python -m scripts.evaluate
python -m pytest -q                 # versioning, ACLs, refusals, citations
uvicorn app.main:app --reload
curl -s localhost:8000/ask -H 'content-type: application/json' -d '{"question":"Is shipping free?"}'
```

Set `ANTHROPIC_API_KEY` to turn on LLM-written answers (with citation validation).
The dense encoder is LSA so everything runs offline; swap `DenseIndex.encode` for an embedding API and the matrix for pgvector or Qdrant in production.

## What production adds

PDF/DOCX/Confluence loaders with OCR, a reranker model, roles taken from SSO tokens, a feedback button feeding the eval set, and dashboards for unanswered questions (the content team's to-do list).

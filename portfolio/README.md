# Dworld Technology · Portfolio

**Live portfolio with case studies: [portfolio.dworld.store](https://portfolio.dworld.store)**

Six working projects, one per service, each built around a real business problem and the hard parts that make it real: concurrency, data leakage, idempotency, timezones, compliance rules and honest evaluation. Every project ships with tests (all of it runs on a laptop CPU except the GPU training step in 04), and has a README written as a case study.

| # | Project | Service | Business problem | Proof |
|---|---|---|---|---|
| 01 | [Support Inbox Autopilot](01-support-inbox-autopilot) · [live](https://inbox.dworld.store) | Workflow design (n8n) | Automate repetitive support emails without sending a wrong reply | 0 wrong auto-replies on unseen messages; every miss routed to a person |
| 02 | [Company Knowledge Assistant](02-rag-knowledge-assistant) · [live](https://rag.dworld.store) | RAG | Answer policy questions from conflicting docs without leaking HR files | Hybrid MRR 1.00 vs 0.894 BM25; 4/4 correct refusals |
| 03 | [Invoice Data Extraction Model](03-invoice-extraction-model) · [live](https://invoice.dworld.store) | Model training | Stop re-typing supplier invoices, including layouts never seen before | 93.8% all-fields-correct on unseen layouts vs 0% regex; 90% straight-through, 0 errors |
| 04 | [On-Brand Support LLM](04-brand-voice-finetune) · [live](https://tune.dworld.store) | Fine-tuning (LoRA/QLoRA) | A private model that writes like the best agents and quotes policy exactly | Data pipeline + brand-rule eval harness; QLoRA config for one 16 GB GPU |
| 05 | [WhatsApp Order Assistant](05-whatsapp-order-assistant) · [live](https://whatsapp.dworld.store) | WhatsApp Business API | Take orders on WhatsApp without overselling or breaking Meta's rules | Signed webhooks, exactly-once processing, stock race test, 24h-window templates |
| 06 | [Booking SaaS MVP](06-booking-saas-mvp) · [live](https://book.dworld.store) | AI websites & vibe coding | Harden a vibe-coded booking app for real customers | 10-way race → 1 booking; DST-safe; tenant isolation; Docker + CI |

## Run everything

```bash
for p in portfolio/0*/; do (cd "$p" && pip install -q -r requirements.txt && python -m pytest -q); done
```

GitHub Actions runs the same tests on every push (`.github/workflows/portfolio-tests.yml`), plus the edge Worker tests (`edge/test/`).

## Deployment

| Host | Runs on |
|---|---|
| portfolio.dworld.store, book.dworld.store | Cloudflare Worker `dworld-portfolio` + D1 (`edge/`) |
| inbox, rag, invoice, tune, whatsapp .dworld.store | Render (Python, free plan) behind the same Worker, which shows a wake-up screen during cold starts |

## A note on data

Client data is private, so every project generates realistic sample data (messy text, OCR noise, duplicates, PII) with a script in its `scripts/` folder. Results are measured on that data and reported with their limits. On a client engagement the same evaluation runs on the client's own data first.

## Work with us

Contract development, end-to-end builds or a single hard problem: [info@dworld.store](mailto:info@dworld.store) · [ai.dworld.store](https://ai.dworld.store) · [LinkedIn](https://www.linkedin.com/company/dworld93/)

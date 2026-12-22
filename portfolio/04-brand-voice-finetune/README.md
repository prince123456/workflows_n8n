# 04 · On-Brand Support LLM (LoRA / QLoRA fine-tuning kit)

> **Live:** [tune.dworld.store](https://tune.dworld.store) · **Case study:** [portfolio.dworld.store/p/brand-voice-studio](https://portfolio.dworld.store/p/brand-voice-studio)
>
> The live studio (`app/main.py`) makes the data half of fine-tuning interactive: a configurable brand rulebook (`scripts/rulebook.py`), live reply scoring, a helpdesk-export dataset builder (CSV/JSONL → de-duplicated, PII-scrubbed, customer-split `train.jsonl`/`validation.jsonl`) and a QLoRA config sized to the chosen model.

**Service:** Fine-tuning · **Stack:** Python, Hugging Face transformers, PEFT, TRL, bitsandbytes · base model: Qwen2.5-1.5B-Instruct (swappable)

## The business problem

A home-goods brand ("Kaveri Home", sample data) wants an AI assistant that sounds like its best agents: warm, brief, uses the customer's name and quotes the returns policy *exactly*. Prompting a general model gets close but drifts: it promises "refund within 24 hours", writes "we regret the inconvenience caused", and costs more per message than a small private model. The brand also doesn't want customer chats sent to a third-party API.

## The hard parts

| Challenge | How this build handles it |
|---|---|
| **Garbage in, garbage out** | The helpdesk export is full of boilerplate, wrong promises and one-word replies. Only conversations that pass the brand rules **and** have CSAT ≥ 4 become training data. On the sample export, only 71% of agent replies passed. |
| **"On-brand" is vague** | The style guide and policy are written as **executable checks** (`scripts/brand_rules.py`). The same checks filter the data and score the model, so "better" has a number. |
| **Memorising customer data** | Phones and emails are scrubbed before training. A tuned model can't leak what it never saw. |
| **Fake good scores** | Train/validation split is **by customer**, so the model is never validated on a person it trained on. Near-duplicate conversations are removed so the validation set isn't a copy of the training set. |
| **GPU cost** | QLoRA: 4-bit base weights + small adapters. The config fits a single 16 GB GPU (free Colab T4). Only the assistant turn is trained (`assistant_only_loss`). |
| **Private deployment** | The output is a LoRA adapter (tens of MB) that loads on top of an open model, served on the client's own infrastructure (vLLM / TGI). |

## Pipeline

```mermaid
flowchart LR
  E[Helpdesk export] --> D[Dedupe] --> P[PII scrub] --> Q[Brand rules + CSAT filter]
  Q --> S[Split by customer] --> T[QLoRA SFT]
  B[Base model] --> T --> A[LoRA adapter]
  A --> G[Generate on validation] --> V[Brand-rule eval: base vs tuned]
```

## What runs here (CPU, no GPU needed)

```bash
pip install -r requirements.txt
python scripts/make_conversations.py   # sample helpdesk export (445 chats)
python -m scripts.prepare_data          # 445 raw -> 400 deduped -> 285 pass filter -> 237 train / 48 val
python -m scripts.evaluate data/validation.jsonl
python -m pytest -q                     # dedupe, PII, customer split, brand rules
```

Data quality on the sample export, scored by the same harness:

| Rule | Raw agent replies | Curated training set |
|---|---|---|
| No banned phrases | 88.5% | 100% |
| No wrong promises | 84.5% | 100% |
| Uses customer's name | 71.0% | 100% |
| States refund timeline (refund chats) | 73.1% | 100% |
| **All rules pass** | **71.0%** | **100%** |

## Training (GPU)

```bash
pip install -r requirements-gpu.txt
python -m scripts.train_lora --config configs/qlora.yaml
python -m scripts.generate --out outputs/base.jsonl
python -m scripts.generate --adapter outputs/kaveri-support-lora --out outputs/tuned.jsonl
python -m scripts.evaluate outputs/base.jsonl outputs/tuned.jsonl
```

The last command prints the base-vs-tuned table for the case study. The training run hasn't been executed in this repo (no GPU here), so no before/after model numbers are claimed. The sample conversations are synthetic and template-based; on a real client export, expect the filter to remove more and the eval to need a human-rated sample alongside the automatic rules.

## What production adds

A human preference review of 100 outputs, DPO on rejected vs accepted replies, a policy-change process (retrain or retrieval for facts that change often), and serving with vLLM behind the same API as the RAG assistant (project 02).

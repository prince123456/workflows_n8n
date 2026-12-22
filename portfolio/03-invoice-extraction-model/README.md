# 03 · Invoice Data Extraction Model

> **Live:** [invoice.dworld.store](https://invoice.dworld.store) · **Case study:** [portfolio.dworld.store/p/invoice-extraction-model](https://portfolio.dworld.store/p/invoice-extraction-model)
>
> The live app accepts text-layer PDFs or pasted text, highlights every extracted value in the document, and can generate fresh test invoices in the two held-out layouts to compare against ground truth.

**Service:** Model training · **Stack:** Python, scikit-learn, FastAPI · trains on a laptop CPU in seconds

## The business problem

A distributor receives a few hundred supplier invoices a week as scans and PDFs. An accounts clerk re-types the invoice number, date, taxable value, GST and total into Tally. It's slow and error-prone, and the obvious fix, regex templates per supplier, breaks the day a new supplier sends a layout nobody has written a rule for.

## The hard parts

| Challenge | How this build handles it |
|---|---|
| **New supplier layouts** | No per-supplier templates. A model learns *where* fields sit (the words around them, position, relation to other numbers) and is evaluated **only on layouts it never saw during training**. |
| **Many look-alike numbers** | Line-item amounts, PO numbers, phone numbers and the due date all look like targets. Every candidate is scored, and only the best one per field wins. |
| **Subtotal vs tax vs total** | Arithmetic features: is this amount ~18% of another? Is it the sum of two others? Structure generalises where wording doesn't. |
| **OCR noise** | `0→O`, `1→l`, `5→S`, `8→B` swaps are repaired in numbers. GSTINs are repaired by position, and ambiguous characters are resolved with the **GSTIN checksum**. |
| **Indian number formats** | `1,23,456.00`, `123,456.00`, `₹`, `Rs.`, `INR`; six date formats. |
| **A wrong number in the books is worse than a slow one** | Business checks (subtotal + tax = total, valid GSTIN checksum) plus per-field confidence. Anything that fails goes to a person instead of accounting. |

## Architecture

```mermaid
flowchart LR
  P[PDF / scan] --> O[OCR text]
  O --> C[Candidate generator: every amount, date, ID]
  C --> F[Context features]
  F --> M[Trained classifiers]
  M --> V{Checks: arithmetic, GSTIN, confidence}
  V -- pass --> A[Post to Tally / Zoho Books]
  V -- fail --> R[Review queue]
```

## Results (`python -m scripts.train_eval`)

Trained on 480 invoices from 6 layouts, tested on 160 invoices from **2 layouts never seen in training** (different labels such as "Value of Supply", "Net Amt", "Balance Due", "Issued On").

| Field | Regex baseline | Trained model |
|---|---|---|
| invoice_no | 0.0% | 100.0% |
| invoice_date | 51.9% | 94.4% |
| subtotal | 0.0% | 100.0% |
| tax | 50.0% | 100.0% |
| total | 0.0% | 100.0% |
| vendor_gstin | 0.0% | 99.4% |
| **all fields correct** | **0.0%** | **93.8%** |

**Straight-through processing: 144 of 160 invoices (90%) went to accounting with no human touch, and none of them had a wrong field.** The other 16 were flagged for review, including every invoice where the model mixed up the invoice and due dates.

The invoices are synthetic (`scripts/make_invoices.py`) so the pipeline runs without client data; real scans add OCR layout noise and the numbers will move. The method (unseen-layout testing, confident-and-checked → auto, everything else → review) is what carries over.

## Run it

```bash
pip install -r requirements.txt
python scripts/make_invoices.py    # regenerate the dataset (optional)
python -m scripts.train_eval       # train, evaluate, save model.pkl
python -m pytest -q                # includes a hand-written invoice in a new layout
uvicorn app.main:app --reload      # POST /extract {"text": "..."}
```

## What production adds

An OCR step (Tesseract, AWS Textract or Azure Document Intelligence) with word coordinates as extra features, a review UI whose corrections become new training data, supplier master-data matching, and a PyTorch layout model (LayoutLM-style) once there are a few thousand labelled real invoices.

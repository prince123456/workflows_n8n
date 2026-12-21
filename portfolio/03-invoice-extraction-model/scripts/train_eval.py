"""Train on layouts 0-5, evaluate on unseen layouts 6-7, compare with a
regex baseline, and measure what reaches accounting unchecked.

    python -m scripts.train_eval
"""
import re

from app.extract import AMOUNT_RE, DATE_RE, to_amount, to_date
from app.model import extract, load, save, train

docs = load()
train_docs = [d for d in docs if d["layout"] <= 5]
test_docs = [d for d in docs if d["layout"] >= 6]
models = train(train_docs)
save(models)

FIELDS = ["invoice_no", "invoice_date", "subtotal", "tax", "total", "vendor_gstin"]


def same(a, b):
    if isinstance(b, float):
        return a is not None and abs(a - b) < 0.01
    return a == b


def regex_baseline(text):
    """What most quick scripts do: grab the number after 'total' and the first date."""
    out = {f: None for f in FIELDS}
    for line in text.splitlines():
        low = line.lower()
        m = AMOUNT_RE.search(line)
        if m and "grand total" in low or (m and low.startswith("total")):
            out["total"] = to_amount(m.group(1))
        if m and ("sub total" in low or "subtotal" in low):
            out["subtotal"] = to_amount(m.group(1))
        if m and re.match(r"(gst|tax|igst)", low):
            out["tax"] = to_amount(m.group(1))
        d = DATE_RE.search(line)
        if d and out["invoice_date"] is None:
            out["invoice_date"] = to_date(d.group(1))
    return out


def report(name, preds, docs):
    print(f"\n{name}")
    for f in FIELDS:
        acc = sum(same(p.get(f), d["labels"][f]) for p, d in zip(preds, docs)) / len(docs)
        print(f"  {f:<13} {acc:6.1%}")
    full = sum(all(same(p.get(f), d["labels"][f]) for f in FIELDS) for p, d in zip(preds, docs)) / len(docs)
    print(f"  {'ALL FIELDS':<13} {full:6.1%}")


print(f"train invoices: {len(train_docs)}  test invoices (unseen layouts): {len(test_docs)}")
report("Regex baseline on unseen layouts", [regex_baseline(d["text"]) for d in test_docs], test_docs)
results = [extract(models, d["text"]) for d in test_docs]
report("Trained model on unseen layouts", [r.fields for r in results], test_docs)

auto = [(r, d) for r, d in zip(results, test_docs) if not r.needs_review]
wrong_auto = sum(not all(same(r.fields[f], d["labels"][f]) for f in FIELDS) for r, d in auto)
print(f"\nStraight-through (no human): {len(auto)}/{len(test_docs)} invoices, of which {wrong_auto} had any wrong field")
print(f"Sent to review: {len(test_docs) - len(auto)}")

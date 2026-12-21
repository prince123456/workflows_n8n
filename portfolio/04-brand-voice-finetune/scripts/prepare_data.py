"""Turn a raw helpdesk export into a clean instruction-tuning dataset.

Steps, each one counted in the report:
  1. drop exact and near-duplicate conversations (word-shingle Jaccard)
  2. scrub PII (phones, emails) so the model can't memorise and leak it
  3. keep only replies that pass the brand rules AND have CSAT >= 4
  4. split train/validation BY CUSTOMER so the same person never appears in both
  5. write chat-format JSONL (system / user / assistant) for SFT

    python -m scripts.prepare_data
"""
from __future__ import annotations

import json
import random
import re
from pathlib import Path

from scripts.brand_rules import check

ROOT = Path(__file__).resolve().parents[1]
SYSTEM = ("You are the customer support assistant for Kaveri Home. Be warm and brief, use the customer's "
          "first name, follow the returns policy exactly and end by offering the next step.")
PHONE = re.compile(r"(?<!\d)(?:\+?91[\s-]?)?[6-9]\d{9}(?!\d)")
EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")


def scrub(t: str) -> str:
    return EMAIL.sub("[EMAIL]", PHONE.sub("[PHONE]", t))


def shingles(t: str, k: int = 3) -> set[str]:
    w = re.findall(r"\w+", t.lower())
    return {" ".join(w[i:i + k]) for i in range(max(len(w) - k + 1, 1))}


def dedupe(rows: list[dict], threshold: float = 0.95) -> list[dict]:
    kept, sigs = [], []
    for r in rows:
        s = shingles(" ".join(m["text"] for m in r["messages"]))
        if any(len(s & o) / len(s | o) >= threshold for o in sigs):
            continue
        kept.append(r)
        sigs.append(s)
    return kept


def to_example(r: dict) -> dict:
    cust, agent = r["messages"][0], r["messages"][1]
    return {"messages": [
        {"role": "system", "content": SYSTEM},
        {"role": "user", "content": f"Customer name: {cust['name']}\n{scrub(cust['text'])}"},
        {"role": "assistant", "content": scrub(agent["text"])},
    ], "meta": {"intent": r["intent"], "customer_id": r["customer_id"], "name": cust["name"]}}


def split_by_customer(examples: list[dict], val_share: float = 0.15, seed: int = 0):
    customers = sorted({e["meta"]["customer_id"] for e in examples})
    random.Random(seed).shuffle(customers)
    val_ids = set(customers[: max(1, int(len(customers) * val_share))])
    train = [e for e in examples if e["meta"]["customer_id"] not in val_ids]
    val = [e for e in examples if e["meta"]["customer_id"] in val_ids]
    return train, val


def main() -> None:
    raw = [json.loads(l) for l in (ROOT / "data" / "raw_conversations.jsonl").read_text().splitlines() if l]
    stats = {"raw": len(raw)}
    rows = dedupe(raw)
    stats["after_dedupe"] = len(rows)
    good = []
    for r in rows:
        name = r["messages"][0]["name"]
        passes = all(check(r["messages"][1]["text"], name, r["intent"]).values())
        if passes and (r.get("csat") or 0) >= 4:
            good.append(r)
    stats["passed_quality_filter"] = len(good)
    examples = [to_example(r) for r in good]
    train, val = split_by_customer(examples)
    stats["train"], stats["validation"] = len(train), len(val)
    for name, data in (("train", train), ("validation", val)):
        (ROOT / "data" / f"{name}.jsonl").write_text("\n".join(json.dumps(e) for e in data) + "\n")
    print(json.dumps(stats, indent=2))


if __name__ == "__main__":
    main()

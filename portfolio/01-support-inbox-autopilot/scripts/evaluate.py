"""Evaluate the intent classifier honestly.

1. Template-held-out split: whole message templates are held out, so the model
   is tested on phrasings it never saw (a random row split would leak and
   report a meaningless 100%).
2. A small hand-written hold-out set of realistic messages (data/holdout.csv).

    python -m scripts.evaluate
"""
import csv
from pathlib import Path

from sklearn.metrics import accuracy_score, classification_report
from sklearn.model_selection import GroupShuffleSplit

from app.classifier import DATA, build_pipeline

rows = list(csv.DictReader(DATA.open(encoding="utf-8")))
texts = [r["text"] for r in rows]
labels = [r["intent"] for r in rows]
groups = [r["template"] for r in rows]

tr, te = next(GroupShuffleSplit(n_splits=1, test_size=0.3, random_state=1).split(texts, labels, groups))
pipe = build_pipeline().fit([texts[i] for i in tr], [labels[i] for i in tr])
pred = pipe.predict([texts[i] for i in te])
print("== unseen-template split ==")
print(classification_report([labels[i] for i in te], pred, digits=3, zero_division=0))

hold = list(csv.DictReader((Path(DATA).parent / "holdout.csv").open(encoding="utf-8")))
full = build_pipeline().fit(texts, labels)
hp = full.predict([h["text"] for h in hold])
print(f"== hand-written holdout: accuracy {accuracy_score([h['intent'] for h in hold], hp):.3f} on {len(hold)} messages ==")
for h, p in zip(hold, hp):
    if p != h["intent"]:
        print(f"  MISS  expected={h['intent']:<12} got={p:<12} {h['text'][:70]}")

# The metric the business actually cares about: wrong answers sent without a human.
from app.agent import CONFIDENCE_FLOOR  # noqa: E402

proba = full.predict_proba([h["text"] for h in hold]).max(axis=1)
confident = [(h, p) for h, p, c in zip(hold, hp, proba) if c >= CONFIDENCE_FLOOR]
wrong_confident = sum(p != h["intent"] for h, p in confident)
print(f"== routing safety: {len(confident)}/{len(hold)} above confidence floor {CONFIDENCE_FLOOR}, "
      f"{wrong_confident} of those wrong; every miss went to human review ==" if wrong_confident == 0 else
      f"== routing safety: {wrong_confident} confident mistakes - tune the floor ==")

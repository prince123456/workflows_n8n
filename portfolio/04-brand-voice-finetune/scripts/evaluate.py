"""Score replies against the brand rules and compare systems side by side.

    python -m scripts.evaluate data/validation.jsonl                      # human reference replies
    python -m scripts.evaluate outputs/base.jsonl outputs/tuned.jsonl    # base vs fine-tuned

Accepts either chat-format examples (scores the assistant turn) or
{"reply", "meta"} rows written by scripts/generate.py.
"""
from __future__ import annotations

import json
import sys
from collections import defaultdict

from scripts.brand_rules import check


def rows(path: str):
    for line in open(path, encoding="utf-8"):
        if not line.strip():
            continue
        r = json.loads(line)
        reply = r["reply"] if "reply" in r else r["messages"][-1]["content"]
        yield reply, r["meta"]


def evaluate(path: str) -> dict[str, float]:
    totals, n, perfect = defaultdict(int), defaultdict(int), 0
    count = 0
    for reply, meta in rows(path):
        c = check(reply, meta.get("name"), meta.get("intent"))
        for k, v in c.items():
            totals[k] += v
            n[k] += 1
        perfect += all(c.values())
        count += 1
    out = {k: totals[k] / n[k] for k in sorted(totals)}
    out["ALL RULES PASS"] = perfect / max(count, 1)
    return out


def main() -> None:
    paths = sys.argv[1:] or ["data/validation.jsonl"]
    results = {p: evaluate(p) for p in paths}
    keys = list(next(iter(results.values())))
    print(f"{'rule':<24}" + "".join(f"{p.split('/')[-1]:>18}" for p in paths))
    for k in keys:
        print(f"{k:<24}" + "".join(f"{results[p].get(k, 0):>18.1%}" for p in paths))


if __name__ == "__main__":
    main()

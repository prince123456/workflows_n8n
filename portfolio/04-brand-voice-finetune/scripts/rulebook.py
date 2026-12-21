"""Configurable brand rulebook: a client's style guide as data, checked as code.

`scripts/brand_rules.py` holds one fixed example rulebook used by the offline
pipeline and tests; this module lets any brand define its own in the web app.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field


@dataclass
class Rulebook:
    banned_phrases: list[str] = field(default_factory=lambda: [
        "we regret", "inconvenience caused", "kindly do the needful", "as per policy", "dear customer",
        "dear sir", "your concern is noted", "please be informed"])
    forbidden_promises: list[str] = field(default_factory=lambda: ["24 hours", "guaranteed", "100%"])
    required_phrases: list[str] = field(default_factory=list)
    min_words: int = 12
    max_words: int = 90
    use_customer_name: bool = True
    end_with_next_step: bool = True

    @classmethod
    def from_dict(cls, d: dict | None) -> "Rulebook":
        d = d or {}
        rb = cls()
        for k in ("banned_phrases", "forbidden_promises", "required_phrases"):
            if k in d:
                setattr(rb, k, [s.strip() for s in d[k] if isinstance(s, str) and s.strip()][:40])
        for k in ("min_words", "max_words"):
            if k in d:
                setattr(rb, k, max(0, min(int(d[k]), 1000)))
        for k in ("use_customer_name", "end_with_next_step"):
            if k in d:
                setattr(rb, k, bool(d[k]))
        return rb

    def check(self, reply: str, customer_name: str | None = None) -> list[dict]:
        low = reply.lower()
        words = len(reply.split())
        out = []

        def add(rule, ok, detail=""):
            out.append({"rule": rule, "pass": bool(ok), "detail": detail})

        hits = [b for b in self.banned_phrases if b.lower() in low]
        add("No banned phrases", not hits, ", ".join(f'"{h}"' for h in hits))
        bad = [p for p in self.forbidden_promises if re.search(r"\b" + re.escape(p.lower()) + r"(?!\w)", low)]
        add("No promises outside policy", not bad, ", ".join(f'"{h}"' for h in bad))
        add(f"Length {self.min_words}-{self.max_words} words", self.min_words <= words <= self.max_words, f"{words} words")
        if self.use_customer_name:
            ok = bool(customer_name) and customer_name.lower() in low
            add("Uses the customer's name", ok, "" if customer_name else "no name given")
        if self.end_with_next_step:
            add("Ends by offering a next step", reply.rstrip().endswith("?"), "")
        for p in self.required_phrases:
            add(f'States "{p}"', p.lower() in low, "")
        return out

    def passes(self, reply: str, customer_name: str | None = None) -> bool:
        return all(r["pass"] for r in self.check(reply, customer_name))

"""Candidate-ranking invoice extractor.

1. Generate candidates with permissive patterns: every amount, date and
   ID-like token in the document (high recall, low precision).
2. Describe each candidate by its context: words to its left on the same
   line, the line above, position in the document, rank among amounts.
3. A trained classifier scores which candidate is the total, the tax, the
   invoice date and so on. The best-scoring candidate per field wins.
4. Business rules validate the result (subtotal + tax = total, GSTIN
   checksum). Anything that fails is sent to a human instead of accounting.

Learning from context rather than hard-coding "Grand Total:" is what lets the
model handle supplier layouts it has never seen.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime

AMOUNT_RE = re.compile(r"(?<![\w.])(?:[₹]|rs\.?|inr)?\s*([0-9OlSB][0-9OlSB,]*\.[0-9OlSB]{2})(?![\w])", re.I)
DATE_RE = re.compile(
    r"\b(\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2} [A-Z][a-z]{2} \d{4}|[A-Z][a-z]{2} \d{1,2}, \d{4})\b")
# Invoice numbers come in many shapes: 12345, INV-12345, SKP/2026/0412, GST-24-25/118
ID_RE = re.compile(r"(?<![\w/-])([A-Z]{0,5}[-/]?[0-9OlSB]{2,6}(?:[-/][0-9A-Z]{1,8}){0,3})(?![\w/-])")
GSTIN_RE = re.compile(r"\b([0-9OlSB]{2}[A-Z]{5}[0-9OlSB]{4}[A-Z][0-9A-Z]Z[0-9A-Z])\b")
WORD_RE = re.compile(r"[a-z]+")
OCR_DIGITS = str.maketrans({"O": "0", "l": "1", "S": "5", "B": "8"})
DATE_FMTS = ["%d/%m/%Y", "%d-%m-%Y", "%d %b %Y", "%Y-%m-%d", "%d.%m.%Y", "%b %d, %Y"]
ALNUM = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"


@dataclass
class Candidate:
    kind: str          # amount | date | id
    raw: str
    value: object
    line_no: int
    n_lines: int
    left: str          # text left of the candidate on its line
    prev_line: str


def to_amount(raw: str) -> float | None:
    try:
        return float(raw.translate(OCR_DIGITS).replace(",", ""))
    except ValueError:
        return None


def to_date(raw: str) -> str | None:
    for f in DATE_FMTS:
        try:
            return datetime.strptime(raw, f).date().isoformat()
        except ValueError:
            pass
    return None


def fix_id(raw: str) -> str:
    m = re.match(r"([A-Z]*[-/]?)(.*)", raw)
    return m.group(1) + m.group(2).translate(OCR_DIGITS)


def looks_like_id(raw: str) -> bool:
    digits = sum(ch.isdigit() for ch in raw.translate(OCR_DIGITS))
    return digits >= 3 and not re.fullmatch(r"\d{1,2}", raw)


def gstin_valid(g: str) -> bool:
    if len(g) != 15:
        return False
    total = 0
    for i, ch in enumerate(g[:14]):
        if ch not in ALNUM:
            return False
        p = ALNUM.index(ch) * (1 if i % 2 == 0 else 2)
        total += p // 36 + p % 36
    return ALNUM[(36 - total % 36) % 36] == g[14]


def candidates(text: str) -> list[Candidate]:
    lines = text.splitlines()
    out: list[Candidate] = []
    for i, line in enumerate(lines):
        prev = lines[i - 1] if i else ""
        taken: list[tuple[int, int]] = []
        for m in DATE_RE.finditer(line):
            v = to_date(m.group(1))
            if v:
                out.append(Candidate("date", m.group(1), v, i, len(lines), line[: m.start()], prev))
                taken.append(m.span())
        for m in AMOUNT_RE.finditer(line):
            v = to_amount(m.group(1))
            if v is not None:
                out.append(Candidate("amount", m.group(1), v, i, len(lines), line[: m.start()], prev))
                taken.append(m.span())
        if "gstin" in line.lower():
            continue
        for m in ID_RE.finditer(line):
            if any(a <= m.start() < b for a, b in taken) or not looks_like_id(m.group(1)):
                continue
            if re.fullmatch(r"\d{10,}", m.group(1)):
                continue
            out.append(Candidate("id", m.group(1), fix_id(m.group(1)), i, len(lines), line[: m.start()], prev))
    return out


def features(c: Candidate, siblings: list[Candidate]) -> dict:
    left_words = WORD_RE.findall(c.left.lower())[-4:]
    f: dict[str, float] = {f"L:{w}": 1.0 for w in left_words}
    f.update({f"P:{w}": 0.5 for w in WORD_RE.findall(c.prev_line.lower())[-3:]})
    if left_words:
        f[f"L1:{left_words[-1]}"] = 1.0
    f["pos"] = c.line_no / max(c.n_lines, 1)
    f["starts_line"] = float(not c.left.strip())
    f["has_colon"] = float(":" in c.left)
    f["left_len"] = min(len(c.left), 40) / 40
    if c.kind == "amount":
        amts = sorted({s.value for s in siblings if s.kind == "amount"}, reverse=True)
        rank = amts.index(c.value)
        f["rank0"], f["rank1"], f["rank2"] = float(rank == 0), float(rank == 1), float(rank == 2)
        f["is_line_item"] = float(" x " in c.left)
        # tax-like: is this ~18% of another amount on the page?
        f["is_18pct"] = float(any(abs(c.value - 0.18 * a) < 0.02 for a in amts if a != c.value))
        f["is_sum"] = float(any(abs(c.value - (a + b)) < 0.02 for a in amts for b in amts if a != b))
    if c.kind == "id":
        f["has_prefix"] = float(bool(re.match(r"[A-Z]", c.raw)))
        f["po"] = float("po" in c.left.lower())
    return f


def find_gstin(text: str) -> tuple[str | None, bool]:
    """Vendor GSTIN is the first one on the page (the header, not 'Buyer GSTIN').
    OCR errors are fixed by position: GSTIN chars 0-1 and 7-10 are digits."""
    for line in text.splitlines():
        if "buyer" in line.lower():
            continue
        m = GSTIN_RE.search(line)
        if m:
            g = list(m.group(1))
            for i in (0, 1, 7, 8, 9, 10):
                g[i] = g[i].translate(OCR_DIGITS)
            g = "".join(g)
            return repair_gstin(g)
    return None, False


def repair_gstin(g: str) -> tuple[str, bool]:
    """Positions 12 and 14 may be a digit or a letter, so OCR swaps there are
    ambiguous. Try the alternatives and keep the one whose checksum is valid."""
    if gstin_valid(g):
        return g, True
    alt = {"O": "0", "0": "O", "l": "1", "1": "l", "S": "5", "5": "S", "B": "8", "8": "B"}
    for a in (g[12], alt.get(g[12], g[12])):
        for b in (g[14], alt.get(g[14], g[14])):
            cand = g[:12] + a + g[13] + b
            if gstin_valid(cand):
                return cand, True
    return g, False

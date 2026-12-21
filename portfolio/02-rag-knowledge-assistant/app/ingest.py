"""Parse markdown docs with front-matter into heading-aware chunks.

Each chunk keeps its document metadata (title, version, effective date,
access level) and its heading path, which is what gets cited.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path

DOCS = Path(__file__).resolve().parents[1] / "data" / "docs"


@dataclass
class Chunk:
    id: str
    doc: str
    title: str
    section: str
    text: str
    version: int
    effective: str
    access: str
    superseded: bool = False
    meta: dict = field(default_factory=dict)

    @property
    def citation(self) -> str:
        return f"{self.doc} § {self.section}"


def parse_front_matter(raw: str) -> tuple[dict, str]:
    m = re.match(r"^---\n(.*?)\n---\n", raw, re.S)
    if not m:
        return {}, raw
    meta = dict(line.split(":", 1) for line in m.group(1).splitlines() if ":" in line)
    return {k.strip(): v.strip() for k, v in meta.items()}, raw[m.end():]


def chunk_file(path: Path) -> list[Chunk]:
    meta, body = parse_front_matter(path.read_text(encoding="utf-8"))
    chunks, section, buf = [], "Overview", []

    def flush():
        text = " ".join(buf).strip()
        if text:
            chunks.append(Chunk(
                id=f"{path.stem}#{len(chunks)}", doc=path.name, title=meta.get("title", path.stem),
                section=section, text=text, version=int(meta.get("version", 1)),
                effective=meta.get("effective", "1970-01-01"), access=meta.get("access", "all"),
            ))

    for line in body.splitlines():
        if line.startswith("## "):
            flush()
            section, buf = line[3:].strip(), []
        elif line.startswith("# "):
            continue
        elif line.strip():
            buf.append(line.strip())
    flush()
    return chunks


def mark_superseded(chunks: list[Chunk]) -> list[Chunk]:
    """Older versions of the same document stay searchable for audits, but are
    flagged so the answerer prefers the current policy."""
    latest: dict[str, str] = {}
    for c in chunks:
        latest[c.title] = max(latest.get(c.title, ""), c.effective)
    for c in chunks:
        c.superseded = c.effective < latest[c.title]
    return chunks


def load_corpus(folder: Path = DOCS) -> list[Chunk]:
    chunks: list[Chunk] = []
    for p in sorted(folder.glob("*.md")):
        chunks.extend(chunk_file(p))
    return mark_superseded(chunks)

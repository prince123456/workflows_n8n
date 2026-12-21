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

    @property
    def source(self) -> str:
        return self.meta.get("source", "")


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
                meta={"source": meta.get("source", "")},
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


def chunk_text(name: str, text: str, access: str = "all", target: int = 700) -> list[Chunk]:
    """Chunk an uploaded document. Markdown keeps its ## headings as sections;
    plain text / PDF text is split on paragraphs into ~700-character parts."""
    text = text.replace("\r\n", "\n")
    if re.search(r"^## ", text, re.M):
        meta, body = parse_front_matter(text)
        chunks, section, buf = [], "Overview", []
        for line in body.splitlines():
            if line.startswith("## "):
                if buf:
                    chunks.append((section, " ".join(buf)))
                section, buf = line[3:].strip(), []
            elif line.strip() and not line.startswith("# "):
                buf.append(line.strip())
        if buf:
            chunks.append((section, " ".join(buf)))
    else:
        paras = [re.sub(r"\s+", " ", p).strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
        chunks, cur = [], ""
        for p in paras:
            if cur and len(cur) + len(p) > target:
                chunks.append((f"Part {len(chunks) + 1}", cur))
                cur = ""
            cur = f"{cur} {p}".strip()
            while len(cur) > target * 1.6:  # very long paragraph: hard split on sentences
                cut = cur.rfind(". ", 0, target) + 1 or target
                chunks.append((f"Part {len(chunks) + 1}", cur[:cut].strip()))
                cur = cur[cut:].strip()
        if cur:
            chunks.append((f"Part {len(chunks) + 1}", cur))
    title = Path(name).stem.replace("-", " ").replace("_", " ")
    return [Chunk(id=f"{name}#{i}", doc=name, title=title, section=sec, text=t, version=1,
                  effective="9999-12-31", access=access) for i, (sec, t) in enumerate(chunks) if t]

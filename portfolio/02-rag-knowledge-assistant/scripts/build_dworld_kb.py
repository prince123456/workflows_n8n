"""Build the live knowledge base from Dworld's real published content.

Sources (all in this repository, so the assistant always matches what is live):
  - dworld-website/index.html   services, process, contact
  - privacy-policy/index.html   the full privacy policy
  - portfolio/*/README.md       the six portfolio case studies

    python scripts/build_dworld_kb.py   ->  data/docs/*.md
Runs automatically on every deploy (see the Render build command).
"""
from __future__ import annotations

import html
import re
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
REPO = HERE.parents[1]
OUT = HERE / "data" / "docs"


def text_of(fragment: str) -> str:
    fragment = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", fragment, flags=re.S)
    t = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", fragment))).strip()
    t = re.sub(r"\s+([,.;:!?)])", r"\1", t)          # "STOP ," -> "STOP,"
    return re.sub(r"([(\"“])\s+", r"\1", t)


def front(title: str, source: str) -> str:
    return f"---\ntitle: {title}\nversion: 1\neffective: {date.today().isoformat()}\naccess: all\nsource: {source}\n---\n"


def website() -> None:
    s = (REPO / "dworld-website" / "index.html").read_text(encoding="utf-8")
    parts = [front("Dworld services", "https://ai.dworld.store/#services"), "# Dworld services\n"]
    parts.append("## About Dworld\nDworld Technology is an AI engineering studio based in India. It offers seven services: "
                 "AI workflow design, RAG systems, model training, LLM fine-tuning, WhatsApp Business API solutions, "
                 "AI websites and vibe coding, and contract development.\n")
    for m in re.finditer(r'<section class="chapter[^"]*" data-name="([^"]+)">(.*?)</section>', s, re.S):
        name, chunk = m.group(1), m.group(2)
        if name == "Dworld Engine":
            continue
        head = text_of((re.search(r"<h2[^>]*>(.*?)</h2>", chunk, re.S) or [None, ""])[1])
        para = text_of((re.search(r"<p[^>]*>(.*?)</p>", chunk, re.S) or [None, ""])[1])
        tags = [text_of(t) for t in re.findall(r"<span>(.*?)</span>", chunk)]
        body = f"{head} {para}" + (f" What this service includes: {', '.join(tags)}." if tags else "")
        parts.append(f"## {name}\n{body}\n")
    OUT.joinpath("dworld-services.md").write_text("\n".join(parts), encoding="utf-8")

    m = re.search(r'id="process"(.*?)</section>', s, re.S)
    steps = re.findall(r"STEP (\d+) (\S+(?: & \S+)?) (.*?)(?= STEP \d+|$)", text_of(m.group(1)))
    doc = [front("How Dworld works", "https://ai.dworld.store/#process"), "# How Dworld works\n",
           "## Delivery process\nDworld runs projects in four steps: " + ", ".join(f"{n}. {t}" for n, t, _ in steps) + ".\n"]
    doc += [f"## Step {n}: {t}\n{d.strip()}\n" for n, t, d in steps]
    if steps:
        doc.append(f"## How a project starts\nEvery Dworld project starts with the {steps[0][1]} step: {steps[0][2].strip()} "
                   "To begin, email info@dworld.store or book a discovery call at book.dworld.store.\n")
    doc.append("## Contact\nFor new projects and general enquiries email info@dworld.store. Existing clients can get "
               "support at support@dworld.store. Dworld is on LinkedIn at linkedin.com/company/dworld93 and the website "
               "is ai.dworld.store. You can book a discovery call at book.dworld.store, and see live demos of Dworld's work at "
               "portfolio.dworld.store.\n")
    OUT.joinpath("dworld-process.md").write_text("\n".join(doc), encoding="utf-8")


def privacy() -> None:
    s = (REPO / "privacy-policy" / "index.html").read_text(encoding="utf-8")
    main = s[s.find("<h1"):] if "<h1" in s else s
    sections = re.split(r"<h2[^>]*>", main)[1:]
    doc = [front("Privacy policy", "https://privacypolicy.dworld.store"), "# Privacy policy\n"]
    for sec in sections:
        title, _, body = sec.partition("</h2>")
        body = re.sub(r"<h3[^>]*>(.*?)</h3>", r" \1: ", body, flags=re.S)
        title = re.sub(r"^\d+\.\s*", "", text_of(title))
        doc.append(f"## {title}\n{text_of(body)}\n")
    OUT.joinpath("privacy-policy.md").write_text("\n".join(doc), encoding="utf-8")


def portfolio() -> None:
    for readme in sorted((REPO / "portfolio").glob("0*/README.md")):
        md = readme.read_text(encoding="utf-8")
        title = md.splitlines()[0].lstrip("# ").split("·", 1)[-1].strip()
        md = re.sub(r"```.*?```", "", md, flags=re.S)                      # drop code / diagrams
        md = re.sub(r"^\|[-| ]+\|$", "", md, flags=re.M)                     # table rules
        md = re.sub(r"^\|(.*)\|$", lambda m: " — ".join(c.strip() for c in m.group(1).split("|")) + ".", md, flags=re.M)
        md = re.sub(r"[*`]", "", md)
        body = md.split("\n", 1)[1]
        OUT.joinpath(f"portfolio-{readme.parent.name}.md").write_text(
            front(f"Portfolio: {title}", f"https://github.com/prince123456/workflows_n8n/tree/main/portfolio/{readme.parent.name}")
            + f"# {title}\n" + body, encoding="utf-8")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    website()
    privacy()
    portfolio()
    print("built", sorted(p.name for p in OUT.glob("*.md")))

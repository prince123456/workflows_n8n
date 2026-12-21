from pathlib import Path

from fastapi.testclient import TestClient

from app.answer import answer
from app.ingest import load_corpus
from app.main import app
from app.retrieval import HybridRetriever

FIX = Path(__file__).parent / "fixtures" / "docs"
fixture_corpus = load_corpus(FIX)
r = HybridRetriever(fixture_corpus)
client = TestClient(app)
WS = "test-workspace-0001"


# --- retrieval behaviour on the benchmark corpus (versioned + restricted docs) ---
def test_answer_has_citation():
    a = answer(r, "How many days do customers have to request a refund?")
    assert a.answered and "30 days" in a.text and a.citations[0].startswith("refund-policy-2025.md")


def test_current_policy_wins_over_superseded():
    a = answer(r, "What is the refund window?")
    assert "30 days" in a.text and "15 days" not in a.text
    assert all(c.superseded for c in fixture_corpus if c.doc == "refund-policy-2024.md")


def test_restricted_doc_needs_role():
    q = "How many days of annual leave do employees get?"
    assert not answer(r, q).answered
    assert "18 days" in answer(r, q, {"hr"}).text


def test_out_of_scope_refuses():
    for q in ("Can I pay with bitcoin?", "What is the CEO's salary?", "Do you deliver to Dubai?"):
        assert not answer(r, q).answered, q


# --- the live API over Dworld's knowledge base ---
def ask(q, **kw):
    return client.post("/ask", json={"question": q, **kw}).json()


def test_live_kb_answers_with_sources():
    a = ask("How can I delete my data?")
    assert a["answered"] and "support@dworld.store" in a["answer"]
    assert a["sources"] and a["sources"][0]["url"]


def test_live_kb_refuses_unknown():
    assert not ask("Who won the cricket world cup?")["answered"]


def test_upload_private_and_team_only_docs():
    doc = b"## Office hours\nThe Surat office is open from 9:30 to 18:30, Monday to Saturday.\n"
    up = client.post("/upload", data={"workspace": WS, "access": "team"}, files={"file": ("handbook.md", doc)})
    assert up.status_code == 200 and up.json()["access"] == "team"
    q = "When is the Surat office open?"
    assert not ask(q, workspace=WS)["answered"]                         # visitor can't see team doc
    assert "9:30" in ask(q, workspace=WS, role="team")["answer"]       # team member can
    assert not ask(q, workspace="other-workspace-1", role="team")["answered"]  # other visitors never can
    docs = client.get("/documents", params={"workspace": WS}).json()
    assert docs["workspace"][0]["doc"] == "handbook.md"
    client.delete("/documents", params={"workspace": WS, "doc": "handbook.md"})
    assert not ask(q, workspace=WS, role="team")["answered"]


def test_upload_rejects_bad_files():
    bad = client.post("/upload", data={"workspace": WS}, files={"file": ("x.exe", b"MZ")})
    assert bad.status_code == 415

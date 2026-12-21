from fastapi.testclient import TestClient

from app.ingest import load_corpus
from app.main import app

client = TestClient(app)


def ask(q, roles=()):
    return client.post("/ask", json={"question": q, "roles": list(roles)}).json()


def test_answer_has_citation():
    a = ask("How many days do customers have to request a refund?")
    assert a["answered"] and "30 days" in a["answer"]
    assert a["citations"][0].startswith("refund-policy-2025.md")


def test_current_policy_wins_over_superseded():
    a = ask("What is the refund window?")
    assert "30 days" in a["answer"] and "15 days" not in a["answer"]


def test_superseded_docs_are_flagged():
    old = [c for c in load_corpus() if c.doc == "refund-policy-2024.md"]
    assert old and all(c.superseded for c in old)


def test_hr_policy_hidden_from_customers():
    a = ask("How many days of annual leave do employees get?")
    assert not a["answered"]
    assert all("leave-policy" not in c for c in a["citations"])


def test_hr_policy_visible_to_hr():
    a = ask("How many days of annual leave do employees get?", roles=["hr"])
    assert a["answered"] and "18 days" in a["answer"]


def test_out_of_scope_refuses():
    for q in ("Can I pay with bitcoin?", "What is the CEO's salary?", "Do you deliver to Dubai?"):
        assert not ask(q)["answered"], q

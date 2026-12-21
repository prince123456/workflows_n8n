import json

from scripts.brand_rules import check, score
from scripts.prepare_data import dedupe, scrub, split_by_customer, to_example


def conv(cid, cust, text, reply="Hi Riya, sure. Anything else?", name="Riya"):
    return {"conversation_id": cid, "customer_id": cust, "intent": "late", "csat": 5,
            "messages": [{"role": "customer", "text": text, "name": name}, {"role": "agent", "text": reply}]}


def test_pii_scrubbed():
    s = scrub("call 9876543210 or riya@gmail.com")
    assert "9876543210" not in s and "gmail" not in s


def test_near_duplicates_removed():
    a = conv("1", "u1", "Where is my order KH-1 please, it is late")
    b = conv("2", "u1", "Where is my order KH-1 please, it is late")
    c = conv("3", "u2", "The lamp arrived broken, what now")
    assert len(dedupe([a, b, c])) == 2


def test_split_never_shares_customers():
    ex = [to_example(conv(str(i), f"u{i % 10}", f"question {i}")) for i in range(50)]
    train, val = split_by_customer(ex)
    assert {e["meta"]["customer_id"] for e in train}.isdisjoint({e["meta"]["customer_id"] for e in val})


def test_brand_rules_reject_boilerplate():
    bad = "Dear customer, we regret the inconvenience caused. Refund will come in 24 hours."
    c = check(bad, "Riya", "refund")
    assert not c["no_banned_phrases"] and not c["no_wrong_promises"]


def test_brand_rules_accept_on_brand_reply():
    good = ("Hi Riya, happy to help with that. You can return the lamp within 30 days of delivery, and once we "
            "receive it your refund reaches your original payment method in 5 to 7 working days. "
            "Want me to book the pickup for you?")
    assert score(good, "Riya", "refund") == 1.0


def test_prepared_files_are_valid_chat_format():
    for line in open("data/train.jsonl"):
        ex = json.loads(line)
        assert [m["role"] for m in ex["messages"]] == ["system", "user", "assistant"]
        assert scrub(ex["messages"][1]["content"]) == ex["messages"][1]["content"]  # no PII left

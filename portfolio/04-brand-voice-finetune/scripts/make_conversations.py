"""Simulate an export of historical support chats (what a client's helpdesk gives us).

Like the real thing, it is messy: duplicates, PII, boilerplate replies, terse
or wrong agent answers, and a CSAT score on some conversations.

    python scripts/make_conversations.py  ->  data/raw_conversations.jsonl
"""
import json
import random
from pathlib import Path

random.seed(3)
NAMES = ["Riya", "Kabir", "Meera", "Arjun", "Sana", "Dev", "Isha", "Rohan", "Neha", "Vikram"]
ITEMS = ["bedsheet set", "cushion covers", "table lamp", "curtains", "dinner set", "wall clock"]

QUESTIONS = {
    "refund": "Hi, I want to return the {item} from order {oid}. How long will the refund take?",
    "late": "My {item} (order {oid}) was supposed to arrive yesterday. Where is it?",
    "damaged": "The {item} in order {oid} arrived damaged. What can I do?",
    "exchange": "Can I exchange the {item} from {oid} for a different colour?",
}

GOOD = {
    "refund": "Hi {name}, happy to help with that. You can return the {item} within 30 days of delivery, and once we receive it your refund reaches your original payment method in 5 to 7 working days. Want me to book the pickup for you?",
    "late": "Hi {name}, sorry your {item} is running late. I've checked order {oid} and it's with the courier, now expected within 2 working days. I'll keep an eye on it, and you'll get a tracking update by SMS. Anything else I can help with?",
    "damaged": "Hi {name}, I'm sorry the {item} arrived damaged. Please share a photo of the item and the box within 48 hours of delivery, and we'll send a free replacement or a full refund, whichever you prefer. Shall I start that for you?",
    "exchange": "Hi {name}, yes, you can exchange the {item} for another colour within 30 days of delivery. Tell me the colour you'd like and I'll arrange the pickup and the new delivery together. Anything else?",
}

BAD = [
    "Dear customer, we regret the inconvenience caused. Kindly do the needful and raise a ticket. As per policy refund will be processed.",
    "ok",
    "Refund will come in 24 hours dont worry",
    "Please check the website FAQ.",
    "Dear Sir/Madam, your concern is noted. Kindly wait for 7-10 business days.",
]


def main():
    rows = []
    for i in range(400):
        intent = random.choice(list(QUESTIONS))
        name, item, oid = random.choice(NAMES), random.choice(ITEMS), f"KH-{random.randint(10000, 99999)}"
        phone = f"9{random.randint(100000000, 999999999)}"
        q = QUESTIONS[intent].format(item=item, oid=oid)
        if random.random() < 0.3:
            q += f" My number is {phone}, email {name.lower()}@gmail.com"
        good = random.random() < 0.7
        reply = GOOD[intent].format(name=name, item=item, oid=oid) if good else random.choice(BAD)
        csat = random.choice([4, 5]) if good else random.choice([1, 2, 3, None])
        conv = {"conversation_id": f"c{i}", "customer_id": f"u{random.randint(1, 120)}", "intent": intent,
                "messages": [{"role": "customer", "text": q, "name": name}, {"role": "agent", "text": reply}],
                "csat": csat}
        rows.append(conv)
        if random.random() < 0.08:  # helpdesk exports love duplicates
            rows.append({**conv, "conversation_id": f"c{i}-dup"})
    out = Path(__file__).resolve().parents[1] / "data" / "raw_conversations.jsonl"
    out.write_text("\n".join(json.dumps(r) for r in rows) + "\n", encoding="utf-8")
    print(f"wrote {len(rows)} conversations to {out}")


if __name__ == "__main__":
    main()

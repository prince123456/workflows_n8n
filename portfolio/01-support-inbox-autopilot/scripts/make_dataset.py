"""Generate a labelled support-ticket dataset for training the intent classifier.

Real projects start from the client's exported inbox. Here we synthesise a
realistic, messy one (typos, mixed tone, order ids, signatures) so the whole
pipeline can be run end to end without private data.

    python scripts/make_dataset.py  ->  data/tickets.csv
"""
import csv
import random
from pathlib import Path

random.seed(7)

OPENERS = ["Hi", "Hello", "hey team", "Dear support", "Good morning", "", "Hi there", "To whom it may concern,"]
CLOSERS = ["Thanks", "Regards", "thx", "Cheers", "Sent from my iPhone", "", "Best,", "Waiting for reply"]

INTENTS = {
    "refund": [
        "I want my money back for order {oid}, the {item} arrived broken",
        "Please refund order {oid}. The {item} is not what I ordered",
        "how do I get a refund? returned the {item} last week",
        "requesting refund for {oid} - item damaged in transit",
        "The {item} stopped working after 2 days, I need a refund not a replacement",
        "refund pls, order {oid}, wrong size",
        "I returned {oid} ten days ago and still no refund on my card",
    ],
    "order_status": [
        "Where is my order {oid}? It's been a week",
        "Can you tell me when {oid} will be delivered",
        "tracking for {oid} hasn't updated since monday",
        "has my {item} shipped yet? order {oid}",
        "status of order {oid}?",
        "My parcel shows delivered but I never got the {item}",
        "When will the {item} arrive, I need it before the weekend",
    ],
    "cancel": [
        "Please cancel order {oid}, I ordered by mistake",
        "cancel my subscription effective immediately",
        "I want to cancel {oid} before it ships",
        "How do I cancel my plan? I don't use it anymore",
        "stop my order {oid} please, found it cheaper elsewhere",
        "Need to cancel the {item} order, duplicate purchase",
    ],
    "billing": [
        "I was charged twice for {oid}",
        "My invoice shows the wrong GST number, please correct it",
        "why was my card charged {amt} this month",
        "Can I get a tax invoice for order {oid}",
        "payment failed but money got deducted from my account",
        "Please update the billing address on my account",
        "Unknown charge of {amt} on my statement from you",
    ],
    "technical": [
        "I can't log in to my account, password reset email never arrives",
        "The app crashes when I open the cart",
        "getting error 500 on checkout page",
        "OTP not received on my phone",
        "The {item} won't connect to wifi, tried resetting",
        "Website is very slow and the payment page doesn't load",
        "How do I pair the {item} with my phone",
    ],
    "complaint": [
        "This is the third time I'm writing. Your service is terrible",
        "Extremely disappointed, the delivery guy was rude",
        "Worst experience ever, I will post this on social media",
        "Nobody replies to my emails, this is unacceptable",
        "I am very angry, the {item} was clearly used before",
        "I will take legal action if this isn't resolved today",
    ],
    "sales_lead": [
        "We are a company of 200 people, do you offer bulk pricing for the {item}?",
        "Interested in a corporate plan for our team, can someone call me",
        "Do you have a reseller program in Gujarat?",
        "Can we get a demo of your enterprise package",
        "Looking to order 500 units of {item}, need a quotation",
        "Partnership enquiry - we run a chain of 12 stores",
    ],
}

ITEMS = ["headphones", "smart watch", "blender", "shoes", "phone case", "air fryer", "laptop bag", "speaker"]


def noisy(text: str) -> str:
    if random.random() < 0.15:
        text = text.lower()
    if random.random() < 0.1:
        i = random.randrange(len(text) - 1)
        text = text[:i] + text[i + 1] + text[i] + text[i + 2:]  # swap typo
    if random.random() < 0.2:
        text += random.choice(["!!", "?", " asap", " urgently", "..."])
    return text


def render(tpl: str) -> str:
    body = tpl.format(
        oid=f"A-{random.randint(1000, 9999)}",
        item=random.choice(ITEMS),
        amt=f"Rs {random.randint(199, 9999)}",
    )
    parts = [random.choice(OPENERS), noisy(body), random.choice(CLOSERS)]
    return " ".join(p for p in parts if p)


def main() -> None:
    out = Path(__file__).resolve().parents[1] / "data" / "tickets.csv"
    rows = []
    for intent, templates in INTENTS.items():
        for _ in range(60):
            t = random.randrange(len(templates))
            rows.append((render(templates[t]), intent, f"{intent}-{t}"))
    random.shuffle(rows)
    with out.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["text", "intent", "template"])
        w.writerows(rows)
    print(f"wrote {len(rows)} rows to {out}")


if __name__ == "__main__":
    main()

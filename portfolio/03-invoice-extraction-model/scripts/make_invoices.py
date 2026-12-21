"""Generate OCR-style invoice texts with ground-truth labels.

Eight vendor layouts with different wording ("Grand Total" / "Amount Payable"
/ "Net Amt"), date formats, Indian digit grouping, decoy numbers (PO numbers,
phone numbers, line-item amounts) and OCR noise. Layouts 0-5 are used for
training; layouts 6-7 are *never seen in training*, which is the real-world
test: a new supplier sends an invoice you've never seen.

    python scripts/make_invoices.py  ->  data/invoices.jsonl
"""
import json
import random
import string
from datetime import date, timedelta
from pathlib import Path

random.seed(11)
ALNUM = string.digits + string.ascii_uppercase


def gstin_checksum(first14: str) -> str:
    total = 0
    for i, ch in enumerate(first14):
        p = ALNUM.index(ch) * (1 if i % 2 == 0 else 2)
        total += p // 36 + p % 36
    return ALNUM[(36 - total % 36) % 36]


def make_gstin() -> str:
    state = f"{random.randint(1, 37):02d}"
    pan = "".join(random.choices(string.ascii_uppercase, k=5)) + f"{random.randint(0, 9999):04d}" + random.choice(string.ascii_uppercase)
    body = state + pan + str(random.randint(1, 9)) + "Z"
    return body + gstin_checksum(body)


def inr(x: float, style: int) -> str:
    whole, frac = f"{x:.2f}".split(".")
    if style == 0:  # Indian grouping 1,23,456.00
        head, tail = whole[:-3], whole[-3:]
        groups = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        if head:
            groups.insert(0, head)
        whole = ",".join(groups + [tail]) if groups else tail
    elif style == 1:
        whole = f"{int(whole):,}"
    return f"{whole}.{frac}"


DATE_FMTS = ["%d/%m/%Y", "%d-%m-%Y", "%d %b %Y", "%Y-%m-%d", "%d.%m.%Y", "%b %d, %Y"]

LAYOUTS = [
    dict(no="Invoice No:", dt="Invoice Date:", sub="Sub Total", tax="GST @18%", tot="Grand Total", cur="Rs."),
    dict(no="Inv #", dt="Date", sub="Taxable Value", tax="IGST", tot="Total Amount", cur="INR"),
    dict(no="Bill No.", dt="Bill Date", sub="Amount", tax="CGST+SGST", tot="Net Payable", cur="₹"),
    dict(no="Invoice Number", dt="Dated", sub="Subtotal", tax="Tax", tot="Total Due", cur=""),
    dict(no="Tax Invoice No", dt="Date of Issue", sub="Total before tax", tax="GST", tot="Invoice Total", cur="Rs"),
    dict(no="Ref No", dt="Inv Date", sub="Gross", tax="Output GST", tot="Amount Payable", cur="INR"),
    # ---- unseen layouts (test only) ----
    dict(no="Document No.", dt="Doc Date", sub="Value of Supply", tax="Total Tax", tot="Net Amt", cur="Rs."),
    dict(no="Invoice ID", dt="Issued On", sub="Sum", tax="GST 18 %", tot="Balance Due", cur="₹"),
]

VENDORS = ["Shree Ganesh Traders", "Patel Electronics Pvt Ltd", "Surat Textiles", "Kaveri Foods LLP",
           "BlueLine Logistics", "Om Packaging Industries", "Navkar Steel", "Arihant Office Supplies"]
ITEMS = ["Corrugated boxes", "LED panels", "Cotton fabric", "Steel rods", "Printer paper A4", "Packaging tape",
         "Office chairs", "Basmati rice 25kg", "Cable 2.5mm", "Shipping charges"]

OCR_SWAPS = {"0": "O", "1": "l", "5": "S", "8": "B"}


def ocr_noise(line: str, rate: float) -> str:
    out = []
    for ch in line:
        if ch in OCR_SWAPS and random.random() < rate * 0.3:
            out.append(OCR_SWAPS[ch])
        elif ch == " " and random.random() < rate:
            out.append("  ")
        else:
            out.append(ch)
    return "".join(out)


def invoice(layout_id: int) -> dict:
    L = LAYOUTS[layout_id]
    style = random.randint(0, 2)
    d = date(2025, 1, 1) + timedelta(days=random.randint(0, 600))
    due = d + timedelta(days=random.choice([15, 30, 45]))
    fmt = random.choice(DATE_FMTS)
    inv_no = random.choice(["INV", "SGT", "PE", "", "B"]) + random.choice(["-", "/", ""]) + str(random.randint(100, 99999))
    po_no = f"PO-{random.randint(1000, 9999)}"
    gstin = make_gstin()
    buyer_gstin = make_gstin()

    lines_items, subtotal = [], 0.0
    for _ in range(random.randint(1, 5)):
        qty, rate = random.randint(1, 200), round(random.uniform(20, 9000), 2)
        amt = round(qty * rate, 2)
        subtotal += amt
        lines_items.append(f"{random.choice(ITEMS):<22} {qty:>4} x {inr(rate, style):>10}  {inr(amt, style):>12}")
    subtotal = round(subtotal, 2)
    tax = round(subtotal * 0.18, 2)
    total = round(subtotal + tax, 2)
    cur = (L["cur"] + " ") if L["cur"] else ""

    head = [random.choice(VENDORS).upper(), f"GSTIN: {gstin}", f"Ph: +91 9{random.randint(100000000, 999999999)}", ""]
    meta = [f"{L['no']} {inv_no}", f"{L['dt']} {d.strftime(fmt)}", f"PO Ref: {po_no}", f"Due Date: {due.strftime(fmt)}"]
    random.shuffle(meta)
    body = ["Bill To: Dworld Retail", f"Buyer GSTIN: {buyer_gstin}", "", "Description            Qty      Rate        Amount"]
    foot = ["", f"{L['sub']}: {cur}{inr(subtotal, style)}", f"{L['tax']}: {cur}{inr(tax, style)}",
            f"{L['tot']}: {cur}{inr(total, style)}", "", "Thank you for your business"]
    text_lines = head + meta + body + lines_items + foot
    rate = random.choice([0, 0, 0.05, 0.1])
    text = "\n".join(ocr_noise(l, rate) for l in text_lines)
    return {
        "layout": layout_id, "text": text,
        "labels": {"invoice_no": inv_no, "invoice_date": d.isoformat(), "subtotal": subtotal, "tax": tax,
                   "total": total, "vendor_gstin": gstin},
    }


def main() -> None:
    out = Path(__file__).resolve().parents[1] / "data" / "invoices.jsonl"
    with out.open("w", encoding="utf-8") as f:
        for lid in range(len(LAYOUTS)):
            for _ in range(80):
                f.write(json.dumps(invoice(lid), ensure_ascii=False) + "\n")
    print(f"wrote {80 * len(LAYOUTS)} invoices to {out}")


if __name__ == "__main__":
    main()

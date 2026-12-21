import pytest

from app.extract import gstin_valid, repair_gstin, to_amount
from app.model import extract, load, train

INVOICE = """KAVERI FOODS LLP
GSTIN: 27AAPFU0939F1ZV
Ph: +91 9822012345

Statement Ref: KF/88213
Billing Date 03 Mar 2026
PO Ref: PO-5521
Due Date: 02 Apr 2026
Bill To: Dworld Retail
Buyer GSTIN: 24AAACC1206D1ZM

Description            Qty      Rate        Amount
Basmati rice 25kg        10 x   1,850.00     18,500.00
Packaging tape           20 x      45.50        910.00

Taxable Amount: Rs. 19,410.00
GST: Rs. 3,493.80
Amount Payable: Rs. 22,903.80
"""


@pytest.fixture(scope="module")
def models():
    return train([d for d in load() if d["layout"] <= 5])


def test_unseen_layout_extracts_amounts(models):
    ex = extract(models, INVOICE)
    assert ex.fields["total"] == 22903.80
    assert ex.fields["subtotal"] == 19410.00
    assert ex.fields["tax"] == 3493.80
    assert ex.fields["invoice_date"] == "2026-03-03"
    assert ex.checks["arithmetic"]


def test_tampered_total_is_flagged(models):
    ex = extract(models, INVOICE.replace("22,903.80", "23,903.80"))
    assert ex.needs_review and not ex.checks["arithmetic"]


def test_indian_grouping_and_ocr_digits():
    assert to_amount("1,23,456.50") == 123456.50
    assert to_amount("l2,3O5.OO") == 12305.00


def test_gstin_checksum_and_repair():
    assert gstin_valid("27AAPFU0939F1ZV")
    assert not gstin_valid("27AAPFU0939F1ZX")
    fixed, ok = repair_gstin("27AAPFU0939FlZV")  # OCR read '1' as 'l'
    assert ok and fixed == "27AAPFU0939F1ZV"


def test_api_and_test_invoice_roundtrip():
    from fastapi.testclient import TestClient
    from app.main import app
    c = TestClient(app)
    inv = c.get("/test-invoice").json()
    r = c.post("/extract", json={"text": inv["text"]}).json()
    assert abs(r["fields"]["total"] - inv["truth"]["total"]) < 0.01
    assert r["evidence"]["total"]["line"] >= 0
    assert c.post("/extract-file", files={"file": ("a.exe", b"x" * 30)}).status_code == 415

"""Conversation engine. `handle()` takes one inbound message and returns the
replies to send as plain data, so the whole flow is unit-testable without
calling Meta.

Flow: menu -> browse (list) -> pick product -> quantity -> address -> confirm
-> order placed (stock reserved atomically, CRM event queued).
"""
from __future__ import annotations

import re

from .store import Store

WORD_NUMS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8,
             "nine": 9, "ten": 10, "ek": 1, "do": 2, "teen": 3, "char": 4, "paanch": 5}
GREET = {"hi", "hello", "hey", "menu", "namaste", "hii", "start"}
TRACK_WORDS = ("track", "where is my order", "status", "kahan hai", "kab aayega")
BUY_WORDS = ("buy", "order", "browse", "products", "kharidna", "lena hai")
MAX_QTY = 10


def text(body: str) -> dict:
    return {"type": "text", "body": body}


def buttons(body: str, opts: list[tuple[str, str]]) -> dict:
    return {"type": "buttons", "body": body, "buttons": opts}


def menu(shop: str) -> dict:
    return buttons(f"Hi! I'm the {shop} assistant. What would you like to do?",
                   [("BROWSE", "Browse products"), ("TRACK", "Track my order"), ("AGENT", "Talk to a person")])


def parse_qty(t: str) -> int | None:
    t = t.lower().strip()
    if re.fullmatch(r"\d{1,3}", t):
        return int(t)
    return WORD_NUMS.get(t)


def handle(store: Store, msg: dict) -> list[dict]:
    wa, t, low = msg["from"], msg["text"], msg["text"].lower()
    s = store.session(wa)
    MENU = menu(getattr(store, "shop_name", "our shop"))
    state, data = s["state"], s["data"]

    def go(new_state: str, replies: list[dict], **upd) -> list[dict]:
        store.save_session(wa, new_state, {**data, **upd} if new_state != "start" else {}, msg["ts"])
        return replies

    if msg["type"] == "unsupported":
        return go(state, [text("I can only read text messages right now. Type MENU to see options.")])
    if low in ("stop", "unsubscribe"):
        store.opt_out(wa)
        return go("start", [text("You won't receive offers from us anymore. Order updates will still arrive.")])
    if state == "human" and low != "menu":
        return go("human", [])  # a person is handling this chat; the bot stays quiet
    if low in GREET or t == "MENU":
        return go("menu", [MENU])

    if t == "AGENT":
        return go("human", [text("Connecting you to our team. Someone will reply here shortly (Mon-Sat, 10am-7pm).")])
    if t == "TRACK" or any(w in low for w in TRACK_WORDS):
        orders = store.orders_for(wa)
        if not orders:
            return go("menu", [text("I can't find any orders on this number yet."), MENU])
        lines = [f"#{o['id']}: {o['qty']} x {store.product(o['sku'])['name']} - {o['status']}" for o in orders[:3]]
        return go("menu", [text("Your recent orders:\n" + "\n".join(lines))])
    if t == "BROWSE" or (state in ("start", "menu") and any(w in low for w in BUY_WORDS)):
        items = store.products()
        if not items:
            return go("menu", [text("Everything is sold out right now, please check back tomorrow.")])
        return go("browse", [{"type": "list", "body": "Here's what's in stock:",
                              "rows": [(p["sku"], p["name"], f"Rs {p['price']}") for p in items]}])

    if state == "browse":
        p = store.product(t.upper())
        if not p or p["stock"] <= 0:
            return go("browse", [text("Please pick a product from the list.")])
        return go("qty", [text(f"{p['name']} (Rs {p['price']}). How many would you like? (1-{MAX_QTY})")], sku=p["sku"])

    if state == "qty":
        q = parse_qty(t)
        p = store.product(data["sku"])
        if q is None or not 1 <= q <= MAX_QTY:
            return go("qty", [text(f"Please send a number from 1 to {MAX_QTY}.")])
        if q > p["stock"]:
            return go("qty", [text(f"Sorry, only {p['stock']} left. How many would you like?")])
        return go("address", [text("Great. Please send your full delivery address with pincode.")], qty=q)

    if state == "address":
        if not re.search(r"\b\d{6}\b", t) or len(t) < 15:
            return go("address", [text("That doesn't look complete. Please include street, city and the 6-digit pincode.")])
        p = store.product(data["sku"])
        total = p["price"] * data["qty"]
        return go("confirm", [buttons(
            f"Please confirm:\n{data['qty']} x {p['name']} = Rs {total}\nDeliver to: {t}\nPayment: cash on delivery",
            [("CONFIRM", "Confirm order"), ("CANCEL", "Cancel")])], address=t)

    if state == "confirm":
        if t == "CANCEL":
            return go("menu", [text("Order cancelled. Nothing was charged."), MENU])
        if t != "CONFIRM":
            return go("confirm", [text("Please tap Confirm order or Cancel.")])
        oid = store.place_order(wa, data["sku"], data["qty"], data["address"])
        if oid is None:
            return go("menu", [text("Sorry, that item just sold out while you were ordering. Nothing was charged."), MENU])
        return go("start", [text(f"Order #{oid} confirmed! We'll send tracking details when it ships.")])

    return go(state, [text("Sorry, I didn't get that. Type MENU to see what I can do.")])

# 05 · WhatsApp Order Assistant

> **Live:** [whatsapp.dworld.store](https://whatsapp.dworld.store) · **Case study:** [portfolio.dworld.store/p/whatsapp-order-assistant](https://portfolio.dworld.store/p/whatsapp-order-assistant)
>
> The live page runs the same `handle()` engine in a per-visitor sandbox simulator (editable shop and catalog, two customers for the race test, CRM outbox controls). The real webhook at `/webhook` goes live once the Meta Cloud API token, phone number ID and app secret are set.

**Service:** WhatsApp Business API · **Stack:** Python, FastAPI, WhatsApp Cloud API (Meta Graph), SQLite

## The business problem

A D2C tea brand ("Chai Co.", sample data) takes orders over WhatsApp by hand. Two people copy messages into a spreadsheet, oversell low-stock items, forget to update the CRM, and get the number flagged by Meta for messaging customers outside the allowed window. They want customers to browse, order and track inside WhatsApp, with a person still one tap away.

## The hard parts

| Challenge | How this build handles it |
|---|---|
| **Forged webhooks** | Every POST is verified with the `X-Hub-Signature-256` HMAC of the raw body against the app secret (constant-time compare). Missing or invalid signature → 401. |
| **Meta redelivers webhooks** | Each WhatsApp message id is processed **exactly once** (insert-or-ignore on a processed-ids table). Tested by posting the same payload twice. |
| **Meta's timeout** | The webhook acknowledges immediately and processes in a background task, so slow downstream calls don't trigger retries. |
| **Overselling the last item** | Stock is reserved with a conditional `UPDATE … WHERE stock >= qty` inside an immediate transaction. Two customers racing for the last 3 jars: one gets them, the other is told it sold out and charged nothing. |
| **CRM down = lost orders** | **Transactional outbox:** the CRM event is written in the same transaction as the order and pushed later with retries. |
| **The 24-hour rule** | Proactive updates (e.g. "shipped") go as free text inside the 24-hour customer-service window and as an **approved template** outside it, instead of failing at Meta. |
| **Real customers type anything** | Quantities as "2", "two" or "do"; Hinglish ("kahan hai", "lena hai"); voice notes and images get a polite text-only reply; incomplete addresses (no pincode) are re-asked. |
| **Humans in the loop** | "Talk to a person" hands the chat to the team, and the bot stays silent until the customer types MENU. STOP opts out of marketing. |

## Flow

```mermaid
stateDiagram-v2
  [*] --> menu: hi / menu
  menu --> browse: Browse products
  browse --> qty: pick product (list message)
  qty --> address: valid quantity in stock
  address --> confirm: address with pincode
  confirm --> [*]: CONFIRM → stock reserved + CRM event
  confirm --> menu: CANCEL
  menu --> human: Talk to a person
  human --> menu: MENU
```

## Run it

```bash
pip install -r requirements.txt
python -m pytest -q        # 11 tests: signatures, idempotency, full order over webhook, race, 24h rule, outbox
WA_TOKEN=... WA_PHONE_ID=... WA_APP_SECRET=... WA_VERIFY_TOKEN=... uvicorn app.main:app
```

Point the Meta app's webhook to `https://your-domain/webhook` (subscribe to `messages`) and create a template named `order_shipped` with two body parameters (order number, tracking link). Set `CRM_WEBHOOK_URL` and call `POST /crm/flush` on a schedule (cron or an n8n Schedule node) to sync orders.

## What production adds

Postgres instead of SQLite, a queue (Redis/SQS) instead of in-process background tasks, Razorpay payment links, an LLM tier for free-text questions ("is this tea caffeine-free?") using the RAG assistant from project 02, and a shared inbox UI for the human handoff.

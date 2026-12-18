# Store WhatsApp automation for Magento 2 (n8n)

A free n8n workflow that sends your Magento 2 customers WhatsApp messages through Meta's official
WhatsApp Cloud API:

- **Cash on delivery confirmation.** Every COD order gets a message with **Confirm** and **Cancel**
  buttons. Confirm adds a note to the order (and can change its status). Cancel cancels the order in
  Magento. Fewer fake COD orders means fewer returned parcels.
- **Order confirmation** for prepaid and other orders.
- **Shipping update** with the courier and tracking number as soon as a shipment is created.
- **Abandoned cart reminder** once a cart has been idle for an hour (off by default: it is a marketing
  message, so your checkout must ask for WhatsApp consent).
- **STOP / START** replies, so customers can turn off reminders.

No Magento extension is needed: the workflow reads orders, shipments and carts through Magento's REST
API every 2 minutes. No paid automation platform either: it runs on a self-hosted n8n or n8n Cloud.

> Need it set up for your store? Meta business verification, templates, the n8n server and testing are
> done for you: [WhatsApp order automation for Magento](https://meetshekhat.com/services/whatsapp-order-automation).

## What it costs to run

| | Cost |
|---|---|
| This workflow | Free (MIT licence) |
| n8n | Free when self-hosted on your own server, or an n8n Cloud plan |
| WhatsApp Cloud API | No platform fee from Meta. Meta charges per delivered template message: utility messages (COD, order, shipping) cost much less than marketing messages (cart reminders), and replies inside 24 hours of a customer message are free. See [Meta's pricing](https://developers.facebook.com/docs/whatsapp/pricing). |
| Magento | Nothing: uses the REST API |

## How it works

```
Every 2 minutes ─┐
                 ├─ Settings ─ Route ─┬─ Plan ─┬─ orders    → COD request / order confirmation → note on the order
WhatsApp webhook ┘                    │        ├─ shipments → "your order has shipped"
                                      │        └─ carts     → cart reminder (skips STOP numbers)
                                      ├─ Meta's webhook check (verify token)
                                      └─ customer replies → check signature → Confirm / Cancel the order, STOP / START
```

- Nothing is sent twice: the workflow remembers which orders, shipments and carts it has handled.
- The first run only records what already exists, so old customers never get a message.
- A Confirm or Cancel tap only works from the phone number on the order, only while the order is still
  `new`, and only once. Requests that are not signed with your app secret are ignored.

## Setup

### 1. Magento: an API token

1. **System → Extensions → Integrations → Add New Integration.** Name it `WhatsApp automation`. Under
   **API**, choose *Custom* and tick: Sales → Operations → Orders (with Actions → View, Cancel, Comment),
   Sales → Operations → Shipments, and Carts → Manage carts.
2. Save, then **Activate** and copy the **Access Token**.
3. Magento 2.4.4 and newer: **Stores → Configuration → Services → OAuth → Consumer Settings → Allow
   OAuth Access Tokens to be used as standalone Bearer tokens = Yes.**
4. Check the **Cash On Delivery** payment code. Magento's own is `cashondelivery`. If you use another
   COD extension, put its code in `cod_payment_methods`.

### 2. Meta: WhatsApp Cloud API

1. Create an app at [developers.facebook.com](https://developers.facebook.com/apps) (type *Business*)
   and add the **WhatsApp** product. Meta gives you a free test number to start with.
2. Add your business phone number and finish **business verification** in Meta Business Manager. A
   number used on the Cloud API cannot also be used in the normal WhatsApp Business app, unless your
   provider supports coexistence.
3. Create a **System User** (Business settings → Users → System users). Assign it the app, the **Messaging account** (full control) and the **WhatsApp account** (Messages), then generate a **permanent access token** that has `whatsapp_business_messaging`
   and `whatsapp_business_management`. The temporary token on the API Setup page expires within hours.
4. Note the **Phone number ID** (WhatsApp → API Setup) and the **App secret** (App settings → Basic).
5. Create the 4 message templates below in **WhatsApp Manager → Message templates** and wait for
   approval.

### 3. n8n

1. **Workflows → Import from file**: `workflows/magento-whatsapp.json`.
2. Create 3 credentials:

   | Credential | Type | Values |
   |---|---|---|
   | Magento API token | Header Auth | Name `Authorization`, Value `Bearer <Magento access token>` |
   | WhatsApp Cloud API token | Header Auth | Name `Authorization`, Value `Bearer <permanent access token>` |
   | WhatsApp app secret | Crypto | Hmac Secret = your Meta **App secret** |

3. Open the **Settings** node and fill in your store URL, store name, phone number ID, a long random
   verify token and your template names. Use the Graph API version shown on Meta's API Setup page.
4. **Activate** the workflow, then copy the webhook node's **Production URL**
   (`https://<your-n8n>/webhook/store-whatsapp`).
5. In Meta → WhatsApp → **Configuration → Webhook**, paste that URL and your verify token, and subscribe
   to the **messages** field.
6. Subscribe your app to the WhatsApp Business Account, or Meta will not send customer replies to your
   webhook (only Meta's own test app is subscribed at first):
   `curl -X POST -H "Authorization: Bearer <token>" https://graph.facebook.com/v25.0/<WABA ID>/subscribed_apps`

n8n must be reachable over HTTPS for Meta's webhook. Each run is one n8n execution, so the schedule uses
about 22,000 executions a month, plus one per customer reply: fine on a self-hosted n8n, but more than
the smallest n8n Cloud plans include. Change the schedule to every 10 minutes to use a fifth of that.

## Message templates

Create these in WhatsApp Manager (language: English, or change `template_language`). Variables are filled
in this order. You can change the wording, but keep the number of variables and buttons.

**`cod_confirmation`**: category *Utility*. Buttons: two **Quick reply** buttons, *Confirm order* then
*Cancel order* (in that order).

```
Hi {{1}}, thank you for your order {{2}} of {{3}} at {{4}}.
You chose Cash on Delivery. Please confirm your order so we can ship it.
```

**`order_confirmation`**: category *Utility*.

```
Hi {{1}}, your order {{2}} of {{3}} at {{4}} is confirmed. We will message you when it ships.
```

**`order_shipped`**: category *Utility*.

```
Hi {{1}}, good news: your order {{2}} has shipped with {{3}}. Tracking number: {{4}}. Thank you for shopping with us.
```

**`cart_reminder`**: category *Marketing*. Add the footer *Reply STOP to opt out*.

```
Hi {{1}}, you left something in your cart at {{2}}. Complete your order here: {{3}} Your items are saved for you.
```

## Settings

| Setting | What it does |
|---|---|
| `cod_payment_methods` | Payment codes that get the Confirm/Cancel message |
| `cod_confirmed_status` | Optional order status to set on Confirm. Create it first in Stores → Order Status and assign it to the state *new* |
| `send_order_confirmation` | Message for non-COD orders (sent once the order is `processing`, or `new` for offline methods) |
| `send_shipping_updates` | Message when a shipment is created |
| `abandoned_cart` | Cart reminders (marketing) |
| `cart_delay_minutes` | How long a cart must be idle before the reminder |
| `replies` | Text the customer gets after tapping a button or sending STOP/START |
| `lookback_minutes` | How far back each run looks. Keep it larger than the schedule interval |
| `demo_orders` | For a "try it" page: taps on order numbers starting with `DEMO-` get the `demo_confirmed` / `demo_cancelled` replies and never touch Magento. Off by default |

## Limits

- Messages go to the billing phone number. Numbers with 10 digits get `default_country_code` in front.
- Cart reminders link to the cart page. A guest who switches device will see an empty cart.
- Other messages customers send to your WhatsApp number are not answered by this workflow. Use a
  provider inbox, or a number with coexistence, to chat with customers.
- Tested with Magento Open Source 2.4.9 and n8n 3.5, against the real WhatsApp Cloud API (Graph v25.0) in December 2026: COD request delivered, Confirm tap handled, reply delivered.

## Development

The workflow is built from the code in `src/magento/`:

```
node build.mjs                       # writes workflows/magento-whatsapp.json
```

`test/` has a fake WhatsApp API (`wa-mock.mjs`), a script that places Magento test orders, a script that
sends signed Meta webhook events, and a loader for a local n8n. See `test/README.md`.

## Licence

MIT. Made by [Meet Shekhat](https://meetshekhat.com), Magento developer.

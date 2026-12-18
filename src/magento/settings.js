// ─── SETTINGS: the only node you need to edit ───────────────────────────────
const settings = {
  // Your store
  magento_url: 'https://www.example.com', // Magento base URL, no trailing slash
  store_name: 'Example Store',
  default_country_code: '91', // added to 10-digit phone numbers

  // WhatsApp Cloud API (Meta → WhatsApp → API Setup)
  wa_api_base: 'https://graph.facebook.com/v25.0',
  wa_phone_number_id: 'PHONE_NUMBER_ID',
  wa_verify_token: 'CHANGE-ME-to-a-long-random-string', // same text in Meta → Webhooks
  verify_signature: true, // check Meta's X-Hub-Signature-256 (needs the "WhatsApp app secret" credential)

  // Message templates approved in WhatsApp Manager (names + language)
  template_language: 'en',
  templates: {
    cod: 'cod_confirmation', // utility, 4 body variables, 2 quick-reply buttons
    order: 'order_confirmation', // utility, 4 body variables
    shipped: 'order_shipped', // utility, 4 body variables
    cart: 'cart_reminder', // marketing, 3 body variables (name, store, cart link)
  },

  // What to send
  cod_payment_methods: ['cashondelivery'], // Magento payment codes that need confirmation
  cod_confirmed_status: '', // optional: an order status (assigned to state "new") to set when the customer confirms
  send_order_confirmation: true, // prepaid and other non-COD orders
  send_shipping_updates: true,
  abandoned_cart: false, // marketing: only turn on if your checkout asks for WhatsApp consent
  cart_delay_minutes: 60, // remind after the cart has been idle this long
  cart_url: 'https://www.example.com/checkout/cart/',

  // Replies the customer gets after tapping a button
  replies: {
    confirmed: 'Thank you! Your order {order} is confirmed and will be shipped soon.',
    cancelled: 'Your order {order} has been cancelled. We hope to see you again.',
    already: 'Order {order} was already updated. Reply here if you need help.',
    failed: 'Sorry, we could not update order {order}. Our team will contact you.',
    stop: 'You will not get offers from {store} on WhatsApp any more. Reply START to undo.',
    start: 'Welcome back! You will get offers from {store} again. Reply STOP any time.',
    demo_confirmed: 'Demo: order {order} is confirmed. In a real store this tap adds a note to the order in Magento, so your team ships it.',
    demo_cancelled: 'Demo: order {order} is cancelled. In a real store this tap cancels the order in Magento, so nothing is shipped.',
  },

  lookback_minutes: 30, // how far back each run looks for orders and shipments
  demo_orders: false, // true: taps on order numbers starting with DEMO- get the demo replies, without Magento
};
// ─────────────────────────────────────────────────────────────────────────────

// Work out which trigger started this run: the schedule, Meta's webhook check (GET), or a WhatsApp event (POST).
const trigger = $input.first();
const hook = trigger.json.headers !== undefined;
const query = hook ? trigger.json.query || {} : {};
let route = 'schedule';
if (hook) route = query['hub.mode'] ? 'verify' : 'event';

const verifyOk =
  route === 'verify' && query['hub.mode'] === 'subscribe' && query['hub.verify_token'] === settings.wa_verify_token;

return [
  {
    json: {
      ...settings,
      route,
      verifyOk,
      challenge: verifyOk ? String(query['hub.challenge'] || '') : 'Forbidden',
      headers: hook ? trigger.json.headers : {},
      body: hook ? trigger.json.body : null,
    },
    binary: trigger.binary,
  },
];

// Builds workflows/magento-whatsapp.json from the code in src/magento.
//   node build.mjs
// Code nodes stay readable as separate files; lib.js is copied into the nodes that use it.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const src = (f) => readFileSync(new URL(`./src/magento/${f}`, import.meta.url), 'utf8').trim();
const lib = src('lib.js');
const code = (f, withLib = true) => (withLib ? `${lib}\n\n${src(f)}` : src(f));

// Stable ids, so re-importing updates the same nodes.
const id = (name) => {
  const h = createHash('sha1').update(`mm-wa:${name}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

const CRED = {
  magento: { httpHeaderAuth: { name: 'Magento API token' } },
  whatsapp: { httpHeaderAuth: { name: 'WhatsApp Cloud API token' } },
  secret: { crypto: { name: 'WhatsApp app secret' } },
};
const SET = (field) => `$('Settings').first().json.${field}`;
const WA_URL = `={{ ${SET('wa_api_base')} }}/{{ ${SET('wa_phone_number_id')} }}/messages`;

const nodes = [];
const add = (name, type, typeVersion, position, parameters, extra = {}) =>
  nodes.push({ id: id(name), name, type: `n8n-nodes-base.${type}`, typeVersion, position, parameters, ...extra });

const codeNode = (name, pos, file, withLib = true, extra = {}) =>
  add(name, 'code', 2, pos, { jsCode: code(file, withLib) }, extra);

const http = (name, pos, { method = 'GET', url, body, cred, onError = 'continueRegularOutput' }) =>
  add(
    name,
    'httpRequest',
    4.2,
    pos,
    {
      method,
      url,
      authentication: 'genericCredentialType',
      genericAuthType: 'httpHeaderAuth',
      ...(body ? { sendBody: true, specifyBody: 'json', jsonBody: body } : {}),
      options: {},
    },
    { credentials: CRED[cred], onError },
  );

const switchNode = (name, pos, outputs, expr) =>
  add(name, 'switch', 3.2, pos, { mode: 'expression', numberOutputs: outputs, output: `={{ ${expr} }}` });

const note = (name, pos, size, content) =>
  add(name, 'stickyNote', 1, pos, { content, width: size[0], height: size[1] });

// ── Triggers and settings ────────────────────────────────────────────────────
add('Every 2 minutes', 'scheduleTrigger', 1.2, [0, 300], {
  rule: { interval: [{ field: 'minutes', minutesInterval: 2 }] },
});
add(
  'WhatsApp webhook',
  'webhook',
  2.1,
  [0, 520],
  {
    multipleMethods: true,
    httpMethod: ['GET', 'POST'],
    path: 'store-whatsapp',
    responseMode: 'responseNode',
    options: { rawBody: true },
  },
  { webhookId: id('webhook-path') },
);
codeNode('Settings', [240, 420], 'settings.js', false);
switchNode('Route', [460, 420], 3, `['schedule', 'verify', 'event'].indexOf($json.route)`);

// ── Scheduled: orders, shipments, carts ──────────────────────────────────────
codeNode('Plan', [700, 160], 'plan.js', false);
http('Get recent orders', [940, 0], { url: '={{ $json.ordersUrl }}', cred: 'magento', onError: 'stopWorkflow' });
codeNode('Order messages', [1160, 0], 'order-messages.js');
http('Send order message', [1380, 0], { method: 'POST', url: WA_URL, body: '={{ JSON.stringify($json.payload) }}', cred: 'whatsapp' });
codeNode('Order sent', [1600, 0], 'order-sent.js');
http('Add COD note', [1820, 0], { method: 'POST', url: '={{ $json.url }}', body: '={{ JSON.stringify($json.body) }}', cred: 'magento' });

http('Get recent shipments', [940, 180], { url: '={{ $json.shipmentsUrl }}', cred: 'magento', onError: 'stopWorkflow' });
codeNode('Shipment list', [1160, 180], 'shipment-list.js');
http('Get shipment order', [1380, 180], { url: '={{ $json.url }}', cred: 'magento' });
codeNode('Shipped messages', [1600, 180], 'shipped-messages.js');
http('Send shipping message', [1820, 180], { method: 'POST', url: WA_URL, body: '={{ JSON.stringify($json.payload) }}', cred: 'whatsapp' });

http('Get idle carts', [940, 360], { url: '={{ $json.cartsUrl }}', cred: 'magento', onError: 'stopWorkflow' });
codeNode('Cart messages', [1160, 360], 'cart-messages.js');
http('Send cart reminder', [1380, 360], { method: 'POST', url: WA_URL, body: '={{ JSON.stringify($json.payload) }}', cred: 'whatsapp' });

// ── Webhook: Meta's check and customer replies ───────────────────────────────
add('Answer Meta check', 'respondToWebhook', 1.1, [700, 520], {
  respondWith: 'text',
  responseBody: '={{ $json.challenge }}',
  options: { responseCode: '={{ $json.verifyOk ? 200 : 403 }}' },
});
add('Acknowledge', 'respondToWebhook', 1.1, [700, 720], { respondWith: 'text', responseBody: 'EVENT_RECEIVED', options: {} });
add(
  'Signature',
  'crypto',
  2,
  [920, 720],
  { action: 'hmac', binaryData: true, binaryPropertyName: 'data', type: 'SHA256', encoding: 'hex', dataPropertyName: 'hmac' },
  { credentials: CRED.secret, onError: 'continueRegularOutput' },
);
codeNode('Parse events', [1140, 720], 'parse-events.js', false);
switchNode('Action', [1360, 720], 3, `$json.action.startsWith('demo') ? 2 : $json.action.startsWith('cod') ? 0 : 1`);
http('Find order', [1580, 620], {
  url:
    `={{ ${SET('magento_url')} }}/rest/V1/orders?searchCriteria[filterGroups][0][filters][0][field]=increment_id` +
    '&searchCriteria[filterGroups][0][filters][0][value]={{ encodeURIComponent($json.increment_id) }}',
  cred: 'magento',
});
codeNode('Check order', [1800, 620], 'check-order.js');
switchNode('Decision', [2020, 620], 3, `['confirm', 'cancel', 'already'].indexOf($json.decision)`);
http('Cancel order', [2240, 700], { method: 'POST', url: '={{ $json.cancelUrl }}', cred: 'magento', onError: 'continueErrorOutput' });
http('Add order comment', [2460, 560], {
  method: 'POST',
  url: `={{ $('Check order').item.json.commentUrl }}`,
  body: `={{ JSON.stringify($('Check order').item.json.commentBody) }}`,
  cred: 'magento',
  onError: 'continueErrorOutput',
});
codeNode('Pick reply', [2680, 620], 'order-reply.js', false);
codeNode('Opt-out list', [1580, 820], 'optout.js');
codeNode('Demo reply', [1580, 980], 'demo-reply.js');
http('Send reply', [2900, 720], { method: 'POST', url: WA_URL, body: '={{ JSON.stringify($json.reply) }}', cred: 'whatsapp' });

note('About', [-40, -260], [560, 360], [
  '## Store WhatsApp automation (Magento 2)',
  'Cash on delivery confirmation, order confirmation, shipping updates and abandoned cart reminders on WhatsApp.',
  '',
  '1. Edit the **Settings** node.',
  '2. Create 3 credentials: **Magento API token** and **WhatsApp Cloud API token** (Header Auth: `Authorization` = `Bearer <token>`), and **WhatsApp app secret** (Crypto: Hmac Secret).',
  '3. Get your 4 message templates approved (see README).',
  '4. Put the production webhook URL in Meta → WhatsApp → Configuration, with your verify token.',
  '5. Activate the workflow.',
  '',
  'Free, MIT licence: https://github.com/meetmage-extensions · Setup service: https://meetshekhat.com',
].join('\n'));

// ── Connections ──────────────────────────────────────────────────────────────
const connections = {};
const link = (from, to, out = 0, inIndex = 0) => {
  connections[from] ??= { main: [] };
  const m = connections[from].main;
  while (m.length <= out) m.push([]);
  m[out].push({ node: to, type: 'main', index: inIndex });
};
link('Every 2 minutes', 'Settings');
link('WhatsApp webhook', 'Settings', 0);
link('WhatsApp webhook', 'Settings', 1);
link('Settings', 'Route');
link('Route', 'Plan', 0);
link('Route', 'Answer Meta check', 1);
link('Route', 'Acknowledge', 2);
link('Plan', 'Get recent orders');
link('Plan', 'Get recent shipments');
link('Plan', 'Get idle carts');
link('Get recent orders', 'Order messages');
link('Order messages', 'Send order message');
link('Send order message', 'Order sent');
link('Order sent', 'Add COD note');
link('Get recent shipments', 'Shipment list');
link('Shipment list', 'Get shipment order');
link('Get shipment order', 'Shipped messages');
link('Shipped messages', 'Send shipping message');
link('Get idle carts', 'Cart messages');
link('Cart messages', 'Send cart reminder');
link('Acknowledge', 'Signature');
link('Signature', 'Parse events');
link('Parse events', 'Action');
link('Action', 'Find order', 0);
link('Action', 'Opt-out list', 1);
link('Action', 'Demo reply', 2);
link('Find order', 'Check order');
link('Check order', 'Decision');
link('Decision', 'Add order comment', 0);
link('Decision', 'Cancel order', 1);
link('Decision', 'Pick reply', 2);
link('Cancel order', 'Add order comment', 0);
link('Cancel order', 'Pick reply', 1);
link('Add order comment', 'Pick reply', 0);
link('Add order comment', 'Pick reply', 1);
link('Pick reply', 'Send reply');
link('Opt-out list', 'Send reply');
link('Demo reply', 'Send reply');

const workflow = {
  name: 'Store WhatsApp automation (Magento 2)',
  nodes,
  connections,
  settings: { executionOrder: 'v1', timezone: 'UTC' },
  meta: { templateCredsSetupCompleted: false },
};

mkdirSync(new URL('./workflows/', import.meta.url), { recursive: true });
writeFileSync(new URL('./workflows/magento-whatsapp.json', import.meta.url), `${JSON.stringify(workflow, null, 2)}\n`);
console.log(`workflows/magento-whatsapp.json: ${nodes.length} nodes`);

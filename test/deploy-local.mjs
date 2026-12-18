// Loads workflows/magento-whatsapp.json into the local test n8n (http://localhost:5678) with test settings:
// Magento = Docker store, WhatsApp = test/wa-mock.mjs. Creates the 3 credentials if missing, then activates.
//   node test/deploy-local.mjs <n8n-api-key-file>
// Real WhatsApp instead of the mock: WA_TOKEN_FILE=<file with Meta access token> WA_PHONE_ID=<phone number id>
import { readFileSync } from 'node:fs';

const KEY = readFileSync(process.argv[2], 'utf8').trim();
const N8N = 'http://localhost:5678/api/v1';
export const LOCAL = {
  magentoToken: process.env.MAGENTO_TOKEN,
  waToken: process.env.WA_TOKEN_FILE ? readFileSync(process.env.WA_TOKEN_FILE, 'utf8').trim() : 'test-wa-token',
  appSecret: 'test-app-secret',
  verifyToken: 'test-verify-token',
  phoneNumberId: process.env.WA_PHONE_ID || 'TEST_PHONE_ID',
};
if (!LOCAL.magentoToken) throw new Error('Set MAGENTO_TOKEN');

const api = async (method, path, body) => {
  const res = await fetch(N8N + path, {
    method,
    headers: { 'X-N8N-API-KEY': KEY, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : {};
};

// Credentials: delete and recreate, so a new Magento token is picked up.
const wanted = [
  { name: 'Magento API token', type: 'httpHeaderAuth', data: { name: 'Authorization', value: `Bearer ${LOCAL.magentoToken}` } },
  { name: 'WhatsApp Cloud API token', type: 'httpHeaderAuth', data: { name: 'Authorization', value: `Bearer ${LOCAL.waToken}` } },
  { name: 'WhatsApp app secret', type: 'crypto', data: { hmacSecret: LOCAL.appSecret, signPrivateKey: '', encryptionPassphrase: '' } },
];
const existing = (await api('GET', '/credentials?limit=100')).data || [];
const ids = {};
for (const c of wanted) {
  for (const old of existing.filter((e) => e.name === c.name)) await api('DELETE', `/credentials/${old.id}`);
  ids[c.name] = (await api('POST', '/credentials', c)).id;
}

const wf = JSON.parse(readFileSync(new URL('../workflows/magento-whatsapp.json', import.meta.url), 'utf8'));
for (const node of wf.nodes) {
  for (const cred of Object.values(node.credentials || {})) cred.id = ids[cred.name];
  if (node.name === 'Settings') {
    const set = (key, value) => {
      node.parameters.jsCode = node.parameters.jsCode.replace(new RegExp(`(\\n  ${key}: )[^,\\n]+,`), `$1${value},`);
    };
    set('magento_url', "'http://mm-web'");
    set('store_name', "'MeetMage Test Store'");
    set('wa_api_base', process.env.WA_TOKEN_FILE ? "'https://graph.facebook.com/v25.0'" : "'http://mm-wa-mock:8090/v25.0'");
    set('wa_phone_number_id', `'${LOCAL.phoneNumberId}'`);
    set('wa_verify_token', `'${LOCAL.verifyToken}'`);
    set('abandoned_cart', 'true');
    set('cart_delay_minutes', String(process.env.CART_DELAY || 2));
    set('cart_url', "'http://localhost:8088/checkout/cart/'");
  }
}

const body = { name: wf.name, nodes: wf.nodes, connections: wf.connections, settings: { ...wf.settings, saveDataSuccessExecution: 'all' } };
const list = (await api('GET', '/workflows?limit=100')).data || [];
let found = list.find((w) => w.name === wf.name);
if (found) {
  if (found.active) await api('POST', `/workflows/${found.id}/deactivate`);
  await api('PUT', `/workflows/${found.id}`, body);
} else {
  found = await api('POST', '/workflows', body);
}
await api('POST', `/workflows/${found.id}/activate`);
console.log(`Workflow ${found.id} active. Webhook: http://localhost:5678/webhook/store-whatsapp`);

// Sends a Meta-style WhatsApp webhook event to the local n8n, signed like Meta signs it.
//   node test/send-event.mjs button <from> <PAYLOAD>      e.g. button 919825011111 COD_CONFIRM:000000004
//   node test/send-event.mjs text <from> <text>           e.g. text 919825011111 STOP
//   add --bad-signature to sign with the wrong secret
import { createHmac } from 'node:crypto';

const [kind, from, value] = process.argv.slice(2);
const bad = process.argv.includes('--bad-signature');
const message =
  kind === 'button'
    ? { from, id: `wamid.IN${Date.now()}`, timestamp: `${Math.floor(Date.now() / 1000)}`, type: 'button', button: { payload: value, text: 'tap' } }
    : { from, id: `wamid.IN${Date.now()}`, timestamp: `${Math.floor(Date.now() / 1000)}`, type: 'text', text: { body: value } };

const body = JSON.stringify({
  object: 'whatsapp_business_account',
  entry: [
    {
      id: 'WABA_ID',
      changes: [
        {
          field: 'messages',
          value: {
            messaging_product: 'whatsapp',
            metadata: { display_phone_number: '15550000000', phone_number_id: process.env.WA_PHONE_ID || 'TEST_PHONE_ID' },
            contacts: [{ profile: { name: 'Test' }, wa_id: from }],
            messages: [message],
          },
        },
      ],
    },
  ],
});
const sig = createHmac('sha256', bad ? 'wrong-secret' : 'test-app-secret').update(body).digest('hex');
const res = await fetch('http://localhost:5678/webhook/store-whatsapp', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': `sha256=${sig}` },
  body,
});
console.log(res.status, await res.text());

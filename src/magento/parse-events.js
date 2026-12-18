// Checks that the webhook really came from Meta, then turns button taps and STOP/START texts into actions.
const item = $input.first();
const S = item.json;

if (S.verify_signature) {
  const sent = String(S.headers['x-hub-signature-256'] || '');
  const expected = `sha256=${item.json.hmac}`;
  if (!item.json.hmac || sent !== expected) {
    console.log('WhatsApp webhook ignored: signature does not match (check the app secret credential).');
    return [];
  }
}

const actions = [];
for (const entry of S.body?.entry || []) {
  for (const change of entry.changes || []) {
    const value = change.value || {};
    if (value.metadata?.phone_number_id && value.metadata.phone_number_id !== S.wa_phone_number_id) continue;
    for (const m of value.messages || []) {
      const from = String(m.from || '');
      let action = '';
      let increment_id = '';
      const payload = m.button?.payload || m.interactive?.button_reply?.id || '';
      const match = payload.match(/^COD_(CONFIRM|CANCEL):(.+)$/);
      if (match) {
        action = match[1] === 'CONFIRM' ? 'cod_confirm' : 'cod_cancel';
        increment_id = match[2];
        // Demo orders (a "try it" message from a website) never touch Magento.
        if (increment_id.startsWith('DEMO-')) action = S.demo_orders ? action.replace('cod', 'demo') : '';
      } else if (m.type === 'text') {
        const word = m.text.body.trim().toUpperCase();
        if (['STOP', 'UNSUBSCRIBE'].includes(word)) action = 'stop';
        if (['START', 'SUBSCRIBE'].includes(word)) action = 'start';
      }
      if (action) actions.push({ json: { action, from, increment_id, message_id: m.id } });
    }
  }
}
return actions;

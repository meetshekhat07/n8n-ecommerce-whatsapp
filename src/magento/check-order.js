// Decides what a Confirm/Cancel tap may do. Only the phone number on the order can change it,
// only while the order is still new, and only once (the order history shows an earlier answer).
const CONFIRMED = 'WhatsApp: customer CONFIRMED';
const CANCELLED = 'WhatsApp: customer CANCELLED';
const out = [];
$input.all().forEach((item, i) => {
  const ev = $('Parse events').itemMatching(i).json;
  const o = (item.json.items || [])[0];
  const fill = (text) => text.replace('{order}', ev.increment_id).replace('{store}', S.store_name);
  const reply = (key) => ({ messaging_product: 'whatsapp', to: ev.from, type: 'text', text: { body: fill(S.replies[key]) } });

  if (!o) return; // unknown order number: ignore
  const phone = waNumber(o.billing_address?.telephone);
  if (!phone || phone.slice(-10) !== ev.from.slice(-10)) {
    console.log(`COD reply for ${ev.increment_id} ignored: sent from a different number.`);
    return;
  }

  const answered = (o.status_histories || []).some(
    (h) => String(h.comment || '').startsWith(CONFIRMED) || String(h.comment || '').startsWith(CANCELLED),
  );
  let decision = 'already';
  if (o.state === 'new' && !answered) decision = ev.action === 'cod_confirm' ? 'confirm' : 'cancel';
  const comment =
    decision === 'confirm'
      ? `${CONFIRMED} this cash on delivery order.`
      : `${CANCELLED} this cash on delivery order.`;
  const statusHistory = { comment, is_customer_notified: 0, is_visible_on_front: 0, parent_id: o.entity_id };
  if (decision === 'confirm' && S.cod_confirmed_status) statusHistory.status = S.cod_confirmed_status;

  out.push({
    json: {
      decision,
      entity_id: o.entity_id,
      increment_id: o.increment_id,
      cancelUrl: `${S.magento_url}/rest/V1/orders/${o.entity_id}/cancel`,
      commentUrl: `${S.magento_url}/rest/V1/orders/${o.entity_id}/comments`,
      commentBody: { statusHistory },
      reply: reply(decision === 'confirm' ? 'confirmed' : decision === 'cancel' ? 'cancelled' : 'already'),
      failedReply: reply('failed'),
    },
  });
});
return out;

// New orders: COD orders get a confirm/cancel request, other orders a confirmation.
// The first run only records the orders that already exist, so old customers never get a message.
const seen = seenList('orders');
const orders = ($input.first().json.items || []).sort((a, b) => a.entity_id - b.entity_id);
const out = [];

for (const o of orders) {
  if (seen.has(o.entity_id)) continue;
  const method = o.payment?.method || '';
  const cod = S.cod_payment_methods.includes(method);
  // Wait for COD orders while they are 'new', and for paid orders until they are 'processing'.
  if (!cod && o.state !== 'processing' && o.state !== 'new') continue;
  seen.add(o.entity_id);
  if (seen.first) continue;
  if (!cod && !S.send_order_confirmation) continue;

  const address = o.billing_address || o.extension_attributes?.shipping_assignments?.[0]?.shipping?.address || {};
  const to = waNumber(address.telephone);
  if (!to) continue;

  const name = o.customer_firstname || address.firstname || 'there';
  const total = money(o.grand_total, o.order_currency_code);
  const body = [name, o.increment_id, total, S.store_name];
  out.push({
    json: {
      kind: cod ? 'cod' : 'order',
      entity_id: o.entity_id,
      increment_id: o.increment_id,
      to,
      payload: cod
        ? template(to, S.templates.cod, body, [`COD_CONFIRM:${o.increment_id}`, `COD_CANCEL:${o.increment_id}`])
        : template(to, S.templates.order, body),
    },
  });
}

return out;

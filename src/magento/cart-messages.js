// Carts left idle for cart_delay_minutes get one reminder. Marketing message: skips anyone who replied STOP.
const seen = seenList('carts');
const optout = $getWorkflowStaticData('global').optout || [];
const out = [];
for (const c of $input.first().json.items || []) {
  if (seen.has(c.id)) continue;
  seen.add(c.id);
  if (seen.first) continue;
  const address = c.billing_address || c.extension_attributes?.shipping_assignments?.[0]?.shipping?.address || {};
  const to = waNumber(address.telephone);
  if (!to || optout.includes(to)) continue;
  const name = c.customer?.firstname || address.firstname || 'there';
  out.push({ json: { kind: 'cart', cart_id: c.id, to, payload: template(to, S.templates.cart, [name, S.store_name, S.cart_url]) } });
}
return out;

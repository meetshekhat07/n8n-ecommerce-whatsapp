// One "your order has shipped" message per new shipment.
const out = [];
$input.all().forEach((item, i) => {
  const sh = $('Shipment list').itemMatching(i).json;
  const o = item.json;
  if (!o.increment_id) return; // order lookup failed
  const address = o.billing_address || {};
  const to = waNumber(address.telephone);
  if (!to) return;
  const name = o.customer_firstname || address.firstname || 'there';
  out.push({
    json: {
      kind: 'shipped',
      increment_id: o.increment_id,
      to,
      payload: template(to, S.templates.shipped, [name, o.increment_id, sh.carrier, sh.tracking]),
    },
  });
});
return out;

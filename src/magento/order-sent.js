// After sending: COD orders that got the message get a note in Magento's order history.
const out = [];
$input.all().forEach((item, i) => {
  const msg = $('Order messages').itemMatching(i).json;
  const id = item.json.messages?.[0]?.id;
  if (!id) {
    console.log(`WhatsApp send failed for order ${msg.increment_id}: ${JSON.stringify(item.json.error || item.json)}`);
    return;
  }
  if (msg.kind !== 'cod') return;
  out.push({
    json: {
      url: `${S.magento_url}/rest/V1/orders/${msg.entity_id}/comments`,
      body: {
        statusHistory: {
          comment: `WhatsApp: asked the customer to confirm this cash on delivery order (+${msg.to}).`,
          is_customer_notified: 0,
          is_visible_on_front: 0,
          parent_id: msg.entity_id,
        },
      },
    },
  });
});
return out;

// New shipments since the last run. The first run only records existing shipments.
const seen = seenList('shipments');
const out = [];
for (const sh of ($input.first().json.items || []).sort((a, b) => a.entity_id - b.entity_id)) {
  if (seen.has(sh.entity_id)) continue;
  seen.add(sh.entity_id);
  if (seen.first) continue;
  const track = (sh.tracks || [])[0] || {};
  out.push({
    json: {
      shipment_id: sh.entity_id,
      order_id: sh.order_id,
      carrier: track.title || track.carrier_code || 'our courier',
      tracking: track.track_number || 'not available yet',
      url: `${S.magento_url}/rest/V1/orders/${sh.order_id}`,
    },
  });
}
return out;

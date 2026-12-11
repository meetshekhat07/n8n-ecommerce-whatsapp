// Builds the Magento REST URLs for this run. All times are UTC, like Magento stores them.
const s = $('Settings').first().json;
const now = Date.now();
const fmt = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

const search = (path, filters, extra = '') => {
  const q = [];
  filters.forEach(([field, value, condition], i) => {
    const f = `searchCriteria[filterGroups][${i}][filters][0]`;
    q.push(`${f}[field]=${encodeURIComponent(field)}`);
    q.push(`${f}[value]=${encodeURIComponent(value)}`);
    q.push(`${f}[conditionType]=${condition}`);
  });
  q.push('searchCriteria[pageSize]=100');
  return `${s.magento_url}/rest/V1/${path}?${q.join('&')}${extra}`;
};

const since = fmt(now - s.lookback_minutes * 60000);
const cartTo = fmt(now - s.cart_delay_minutes * 60000);
const cartFrom = fmt(now - (s.cart_delay_minutes + s.lookback_minutes) * 60000);

return [
  {
    json: {
      ordersUrl: search('orders', [
        ['updated_at', since, 'gteq'],
        ['state', 'new,processing', 'in'],
      ]),
      shipmentsUrl: search('shipments', [['created_at', since, 'gteq']]),
      cartsUrl: search('carts/search', [
        ['is_active', '1', 'eq'],
        ['items_count', '0', 'gt'],
        ['updated_at', cartFrom, 'gteq'],
        ['updated_at', cartTo, 'lt'],
      ]),
      runShipments: s.send_shipping_updates,
      runCarts: s.abandoned_cart,
    },
  },
];

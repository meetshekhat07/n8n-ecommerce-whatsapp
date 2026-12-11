// ── shared helpers (the build copies this block into each node that needs it) ──
const S = $('Settings').first().json;

// "+91 98765-43210", "098765 43210", "9876543210" -> "919876543210". Returns '' if it can't be a mobile number.
function waNumber(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length === 10) d = S.default_country_code + d;
  return d.length >= 11 && d.length <= 15 ? d : '';
}

function money(amount, currency) {
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: currency || 'INR' }).format(Number(amount));
  } catch {
    return `${currency || ''} ${Number(amount).toFixed(2)}`.trim();
  }
}

function template(to, name, bodyParams, buttons = []) {
  const components = [{ type: 'body', parameters: bodyParams.map((t) => ({ type: 'text', text: String(t) })) }];
  buttons.forEach((payload, index) =>
    components.push({
      type: 'button',
      sub_type: 'quick_reply',
      index: String(index),
      parameters: [{ type: 'payload', payload }],
    }),
  );
  return { messaging_product: 'whatsapp', to, type: 'template', template: { name, language: { code: S.template_language }, components } };
}

// Remembers which ids already got a message, so nothing is sent twice. Keeps the newest 1000 per list.
function seenList(key) {
  const st = $getWorkflowStaticData('global');
  const first = !Array.isArray(st[key]);
  if (first) st[key] = [];
  return {
    first,
    has: (id) => st[key].includes(String(id)),
    add: (id) => {
      st[key].push(String(id));
      if (st[key].length > 1000) st[key].splice(0, st[key].length - 1000);
    },
  };
}
// ───────────────────────────────────────────────────────────────────────────────

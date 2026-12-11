// STOP / START: keeps the list of numbers that must not get marketing messages (cart reminders).
const st = $getWorkflowStaticData('global');
st.optout = st.optout || [];
return $input.all().map((item) => {
  const { action, from } = item.json;
  const tail = from.slice(-10);
  st.optout = st.optout.filter((n) => n.slice(-10) !== tail);
  if (action === 'stop') st.optout.push(from);
  const text = S.replies[action].replace('{store}', S.store_name);
  return { json: { reply: { messaging_product: 'whatsapp', to: from, type: 'text', text: { body: text } } } };
});

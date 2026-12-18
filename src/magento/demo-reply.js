// Demo orders (DEMO-...): answer the tap with the demo text, without looking up or changing anything in Magento.
return $input.all().map((item) => {
  const { action, from, increment_id } = item.json;
  const text = S.replies[action === 'demo_confirm' ? 'demo_confirmed' : 'demo_cancelled'].replace('{order}', increment_id);
  return { json: { reply: { messaging_product: 'whatsapp', to: from, type: 'text', text: { body: text } } } };
});

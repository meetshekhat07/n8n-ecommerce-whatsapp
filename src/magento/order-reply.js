// Picks the reply after the Magento update: the normal one, or an apology if Magento refused the change.
return $input.all().map((item, i) => {
  const plan = $('Check order').itemMatching(i).json;
  const failed = item.json.error !== undefined || item.json === false;
  if (failed) console.log(`Magento update failed for order ${plan.increment_id}: ${JSON.stringify(item.json.error || item.json)}`);
  return { json: { reply: failed ? plan.failedReply : plan.reply } };
});

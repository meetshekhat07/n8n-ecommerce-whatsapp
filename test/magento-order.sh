#!/usr/bin/env bash
# Place a guest order on the local Docker Magento store (http://localhost:8088).
#   test/magento-order.sh <payment: cashondelivery|checkmo> <telephone> [firstname] [sku]
#   test/magento-order.sh cart <telephone> [firstname] [sku]   -> leave a cart with an address, no order
# Prints the order increment id (or the cart id).
set -euo pipefail
PAY=${1:-cashondelivery}
TEL=${2:-9876543210}
NAME=${3:-Priya}
SKU=${4:-TB-1}
BASE=http://localhost:8088/rest/V1
H=(-s -g -H "Host: localhost:8088" -H "Content-Type: application/json")

CART=$(curl "${H[@]}" -X POST "$BASE/guest-carts" | tr -d '"')
curl "${H[@]}" -X POST "$BASE/guest-carts/$CART/items" \
  -d "{\"cartItem\":{\"sku\":\"$SKU\",\"qty\":1,\"quote_id\":\"$CART\"}}" >/dev/null

ADDR="{\"firstname\":\"$NAME\",\"lastname\":\"Shah\",\"street\":[\"12 MG Road\"],\"city\":\"Ahmedabad\",
\"region\":\"Gujarat\",\"region_id\":580,\"region_code\":\"GJ\",\"postcode\":\"380058\",\"country_id\":\"IN\",\"telephone\":\"$TEL\",\"email\":\"test@example.com\"}"
curl "${H[@]}" -X POST "$BASE/guest-carts/$CART/shipping-information" \
  -d "{\"addressInformation\":{\"shipping_address\":$ADDR,\"billing_address\":$ADDR,
  \"shipping_method_code\":\"flatrate\",\"shipping_carrier_code\":\"flatrate\"}}" >/dev/null

if [ "$PAY" = cart ]; then
  echo "$CART"
  exit 0
fi

OUT=$(curl "${H[@]}" -X PUT "$BASE/guest-carts/$CART/order" \
  -d "{\"paymentMethod\":{\"method\":\"$PAY\"}}")
case "$OUT" in *message*) echo "Order failed: ${OUT:0:300}" >&2; exit 1 ;; esac

# The order API answers with the entity id; look up the increment id for humans.
TOKEN=$(curl "${H[@]}" -X POST "$BASE/integration/admin/token" \
  -d "{\"username\":\"${MAGENTO_ADMIN_USER:-admin}\",\"password\":\"${MAGENTO_ADMIN_PASS:?set MAGENTO_ADMIN_PASS}\"}" | tr -d '"')
curl "${H[@]}" -H "Authorization: Bearer $TOKEN" \
  "$BASE/orders?searchCriteria[sortOrders][0][field]=entity_id&searchCriteria[sortOrders][0][direction]=DESC&searchCriteria[pageSize]=1&fields=items[increment_id,entity_id]" |
  node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const o=JSON.parse(s).items[0];console.log(o.increment_id,o.entity_id)})"

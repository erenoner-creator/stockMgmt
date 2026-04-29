#!/usr/bin/env bash

BASE_URL=http://localhost:3000/api
TS=$(date +%s)  # timestamp suffix — makes every test run use unique keys

# ─── Colors ───────────────────────────────────────────────────────────────────
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# ─── Counters ─────────────────────────────────────────────────────────────────
PASS=0
FAIL=0

# ─── Helper: check <description> <condition_exit_code> ───────────────────────
# Usage: check "description" <0-for-pass | non-zero-for-fail>
check() {
  local desc="$1"
  local code="$2"
  if [ "$code" -eq 0 ]; then
    echo -e "  ${GREEN}✓${NC} ${desc}"
    PASS=$((PASS + 1))
  else
    echo -e "  ${RED}✗${NC} ${desc}"
    FAIL=$((FAIL + 1))
  fi
}

# ─── Helper: require jq ───────────────────────────────────────────────────────
if ! command -v jq &>/dev/null; then
  echo -e "${RED}Error: jq is not installed. Please install jq to run this script.${NC}"
  exit 1
fi

echo ""
echo -e "${YELLOW}==========================================${NC}"
echo -e "${YELLOW}   Smart WMS — Integration Test Suite    ${NC}"
echo -e "${YELLOW}==========================================${NC}"
echo ""

# ─── 1. Health check ──────────────────────────────────────────────────────────
echo -e "${YELLOW}[1] Health Check${NC}"
HEALTH=$(curl -s -o /dev/null -w "%{http_code}" "${BASE_URL}/health")
check "GET /health returns 200" $([ "$HEALTH" = "200" ] && echo 0 || echo 1)

# ─── 2. Create Warehouse ──────────────────────────────────────────────────────
echo ""
echo -e "${YELLOW}[2] Warehouse${NC}"
WH_RESP=$(curl -s -X POST "${BASE_URL}/warehouses" \
  -H "Content-Type: application/json" \
  -d "{\"name\":\"Main Warehouse\",\"location_code\":\"WH-${TS}\",\"total_capacity\":1000}")

WH_ID=$(echo "$WH_RESP" | jq -r '.id // empty')
check "POST /warehouses returns an id" $([ -n "$WH_ID" ] && echo 0 || echo 1)

WH_NAME=$(echo "$WH_RESP" | jq -r '.name // empty')
check "Warehouse name is 'Main Warehouse'" $([ "$WH_NAME" = "Main Warehouse" ] && echo 0 || echo 1)

# GET /:id
WH_GET=$(curl -s "${BASE_URL}/warehouses/${WH_ID}")
WH_GET_LOC=$(echo "$WH_GET" | jq -r '.location_code // empty')
check "GET /warehouses/:id returns location_code WH-${TS}" $([ "$WH_GET_LOC" = "WH-${TS}" ] && echo 0 || echo 1)

# ─── 3. Create Shelf 1 ────────────────────────────────────────────────────────
echo ""
echo -e "${YELLOW}[3] Shelves${NC}"
SHELF1_RESP=$(curl -s -X POST "${BASE_URL}/shelves" \
  -H "Content-Type: application/json" \
  -d "{\"warehouse_id\":\"${WH_ID}\",\"shelf_label\":\"A-1\",\"category_type\":\"electronics\"}")

SHELF1_ID=$(echo "$SHELF1_RESP" | jq -r '.id // empty')
check "POST /shelves (shelf 1) returns an id" $([ -n "$SHELF1_ID" ] && echo 0 || echo 1)

SHELF1_LABEL=$(echo "$SHELF1_RESP" | jq -r '.shelf_label // empty')
check "Shelf 1 label is 'A-1'" $([ "$SHELF1_LABEL" = "A-1" ] && echo 0 || echo 1)

# ─── 4. Create Shelf 2 (transfer target) ──────────────────────────────────────
SHELF2_RESP=$(curl -s -X POST "${BASE_URL}/shelves" \
  -H "Content-Type: application/json" \
  -d "{\"warehouse_id\":\"${WH_ID}\",\"shelf_label\":\"B-1\",\"category_type\":\"electronics\"}")

SHELF2_ID=$(echo "$SHELF2_RESP" | jq -r '.id // empty')
check "POST /shelves (shelf 2) returns an id" $([ -n "$SHELF2_ID" ] && echo 0 || echo 1)

SHELF2_LABEL=$(echo "$SHELF2_RESP" | jq -r '.shelf_label // empty')
check "Shelf 2 label is 'B-1'" $([ "$SHELF2_LABEL" = "B-1" ] && echo 0 || echo 1)

# List shelves filtered by warehouse
SHELVES_LIST=$(curl -s "${BASE_URL}/shelves?warehouse_id=${WH_ID}")
SHELVES_COUNT=$(echo "$SHELVES_LIST" | jq 'length')
check "GET /shelves?warehouse_id= returns 2 shelves" $([ "$SHELVES_COUNT" -eq 2 ] && echo 0 || echo 1)

# ─── 5. Create Product ────────────────────────────────────────────────────────
echo ""
echo -e "${YELLOW}[4] Products${NC}"
PROD_RESP=$(curl -s -X POST "${BASE_URL}/products" \
  -H "Content-Type: application/json" \
  -d "{\"sku\":\"SKU-TEST-${TS}\",\"name\":\"Widget Pro\",\"description\":\"A test widget\"}")

PROD_ID=$(echo "$PROD_RESP" | jq -r '.id // empty')
check "POST /products returns an id" $([ -n "$PROD_ID" ] && echo 0 || echo 1)

PROD_SKU=$(echo "$PROD_RESP" | jq -r '.sku // empty')
check "Product SKU is 'SKU-TEST-${TS}'" $([ "$PROD_SKU" = "SKU-TEST-${TS}" ] && echo 0 || echo 1)

PROD_DELETED=$(echo "$PROD_RESP" | jq '.is_deleted')
check "Product is_deleted is 0" $([ "$PROD_DELETED" = "0" ] && echo 0 || echo 1)

# Duplicate SKU should 409
DUP_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${BASE_URL}/products" \
  -H "Content-Type: application/json" \
  -d "{\"sku\":\"SKU-TEST-${TS}\",\"name\":\"Duplicate Widget\"}")
check "Duplicate SKU returns 409" $([ "$DUP_STATUS" = "409" ] && echo 0 || echo 1)

# ─── 6. Inventory Intake ──────────────────────────────────────────────────────
echo ""
echo -e "${YELLOW}[5] Inventory Intake${NC}"
INTAKE_RESP=$(curl -s -X POST "${BASE_URL}/inventory/intake" \
  -H "Content-Type: application/json" \
  -d "{\"product_id\":\"${PROD_ID}\",\"shelf_id\":\"${SHELF1_ID}\",\"quantity\":50}")

INV_ID=$(echo "$INTAKE_RESP" | jq -r '.id // empty')
check "POST /inventory/intake returns an id" $([ -n "$INV_ID" ] && echo 0 || echo 1)

INV_QTY=$(echo "$INTAKE_RESP" | jq '.quantity')
check "Intake quantity is 50" $([ "$INV_QTY" -eq 50 ] && echo 0 || echo 1)

# Intake again — should increment
INTAKE2_RESP=$(curl -s -X POST "${BASE_URL}/inventory/intake" \
  -H "Content-Type: application/json" \
  -d "{\"product_id\":\"${PROD_ID}\",\"shelf_id\":\"${SHELF1_ID}\",\"quantity\":10}")

INV_QTY2=$(echo "$INTAKE2_RESP" | jq '.quantity')
check "Second intake increments quantity to 60" $([ "$INV_QTY2" -eq 60 ] && echo 0 || echo 1)

# ─── 7. GET /inventory (joined view) ─────────────────────────────────────────
echo ""
echo -e "${YELLOW}[6] Inventory List${NC}"
INV_LIST=$(curl -s "${BASE_URL}/inventory")
INV_LIST_COUNT=$(echo "$INV_LIST" | jq 'length')
check "GET /inventory returns at least 1 entry" $([ "$INV_LIST_COUNT" -ge 1 ] && echo 0 || echo 1)

INV_ENTRY_SKU=$(echo "$INV_LIST" | jq -r '.[0].sku // empty')
check "Inventory entry has sku field" $([ -n "$INV_ENTRY_SKU" ] && echo 0 || echo 1)

INV_ENTRY_WH=$(echo "$INV_LIST" | jq -r '.[0].warehouse_name // empty')
check "Inventory entry has warehouse_name field" $([ -n "$INV_ENTRY_WH" ] && echo 0 || echo 1)

INV_ENTRY_SHELF=$(echo "$INV_LIST" | jq -r '.[0].shelf_label // empty')
check "Inventory entry has shelf_label field" $([ -n "$INV_ENTRY_SHELF" ] && echo 0 || echo 1)

# GET /inventory/:id
INV_GET=$(curl -s "${BASE_URL}/inventory/${INV_ID}")
INV_GET_QTY=$(echo "$INV_GET" | jq '.quantity // empty')
check "GET /inventory/:id returns correct record" $([ -n "$INV_GET_QTY" ] && echo 0 || echo 1)

# ─── 8. Transfer ─────────────────────────────────────────────────────────────
echo ""
echo -e "${YELLOW}[7] Transfer${NC}"
XFER_RESP=$(curl -s -X POST "${BASE_URL}/transfer" \
  -H "Content-Type: application/json" \
  -d "{\"product_id\":\"${PROD_ID}\",\"from_shelf_id\":\"${SHELF1_ID}\",\"to_shelf_id\":\"${SHELF2_ID}\",\"quantity\":20}")

SRC_QTY=$(echo "$XFER_RESP" | jq '.source.quantity')
DST_QTY=$(echo "$XFER_RESP" | jq '.destination.quantity')

check "Transfer: source quantity is 40 (60-20)" $([ "$SRC_QTY" -eq 40 ] && echo 0 || echo 1)
check "Transfer: destination quantity is 20" $([ "$DST_QTY" -eq 20 ] && echo 0 || echo 1)

SRC_SHELF=$(echo "$XFER_RESP" | jq -r '.source.shelf_id')
DST_SHELF=$(echo "$XFER_RESP" | jq -r '.destination.shelf_id')
check "Transfer: source shelf_id matches SHELF1" $([ "$SRC_SHELF" = "$SHELF1_ID" ] && echo 0 || echo 1)
check "Transfer: destination shelf_id matches SHELF2" $([ "$DST_SHELF" = "$SHELF2_ID" ] && echo 0 || echo 1)

# ─── 9. Stock Logs ───────────────────────────────────────────────────────────
echo ""
echo -e "${YELLOW}[8] Stock Logs${NC}"
LOGS_RESP=$(curl -s "${BASE_URL}/stock-logs")
LOGS_COUNT=$(echo "$LOGS_RESP" | jq 'length')
check "GET /stock-logs returns at least 4 log entries (2 intakes + 2 transfer)" \
  $([ "$LOGS_COUNT" -ge 4 ] && echo 0 || echo 1)

# Verify movement types present
HAS_IN=$(echo "$LOGS_RESP" | jq '[.[].movement_type] | map(select(. == "IN")) | length')
HAS_OUT=$(echo "$LOGS_RESP" | jq '[.[].movement_type] | map(select(. == "OUT")) | length')
check "Stock logs include IN movements" $([ "$HAS_IN" -ge 1 ] && echo 0 || echo 1)
check "Stock logs include OUT movements" $([ "$HAS_OUT" -ge 1 ] && echo 0 || echo 1)

# Filter by inventory_id
LOGS_FILTERED=$(curl -s "${BASE_URL}/stock-logs?inventory_id=${INV_ID}")
LOGS_FILTERED_COUNT=$(echo "$LOGS_FILTERED" | jq 'length')
check "GET /stock-logs?inventory_id= returns filtered results" $([ "$LOGS_FILTERED_COUNT" -ge 1 ] && echo 0 || echo 1)

# ─── 10. Transfer with insufficient quantity → 422 ───────────────────────────
echo ""
echo -e "${YELLOW}[9] Transfer — Insufficient Quantity${NC}"
XFER_FAIL_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${BASE_URL}/transfer" \
  -H "Content-Type: application/json" \
  -d "{\"product_id\":\"${PROD_ID}\",\"from_shelf_id\":\"${SHELF1_ID}\",\"to_shelf_id\":\"${SHELF2_ID}\",\"quantity\":100}")
check "Transfer with quantity=100 (insufficient) returns 422" $([ "$XFER_FAIL_STATUS" = "422" ] && echo 0 || echo 1)

# Verify source balance is unchanged after failed transfer
XFER_FAIL_BODY=$(curl -s -X POST "${BASE_URL}/transfer" \
  -H "Content-Type: application/json" \
  -d "{\"product_id\":\"${PROD_ID}\",\"from_shelf_id\":\"${SHELF1_ID}\",\"to_shelf_id\":\"${SHELF2_ID}\",\"quantity\":100}")
FAIL_ERROR=$(echo "$XFER_FAIL_BODY" | jq -r '.error // empty')
check "Failed transfer response contains 'error' field" $([ -n "$FAIL_ERROR" ] && echo 0 || echo 1)

# ─── 11. Soft Delete Product ─────────────────────────────────────────────────
echo ""
echo -e "${YELLOW}[10] Product Soft Delete${NC}"
DEL_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X DELETE "${BASE_URL}/products/${PROD_ID}")
check "DELETE /products/:id returns 204" $([ "$DEL_STATUS" = "204" ] && echo 0 || echo 1)

# Product should not appear in list
PROD_LIST=$(curl -s "${BASE_URL}/products")
PROD_IN_LIST=$(echo "$PROD_LIST" | jq --arg id "$PROD_ID" '[.[] | select(.id == $id)] | length')
check "Soft-deleted product not in GET /products list" $([ "$PROD_IN_LIST" -eq 0 ] && echo 0 || echo 1)

# GET /:id should 404
DEL_GET_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "${BASE_URL}/products/${PROD_ID}")
check "GET /products/:id returns 404 after soft delete" $([ "$DEL_GET_STATUS" = "404" ] && echo 0 || echo 1)

# ─── 12. Warehouse deletion guard ────────────────────────────────────────────
echo ""
echo -e "${YELLOW}[11] Warehouse Delete Guard${NC}"
WH_DEL_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X DELETE "${BASE_URL}/warehouses/${WH_ID}")
check "DELETE /warehouses/:id with shelves returns 409" $([ "$WH_DEL_STATUS" = "409" ] && echo 0 || echo 1)

# ─── 13. Validation errors ───────────────────────────────────────────────────
echo ""
echo -e "${YELLOW}[12] Input Validation${NC}"
BAD_WH=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${BASE_URL}/warehouses" \
  -H "Content-Type: application/json" \
  -d '{"name":"Missing fields"}')
check "POST /warehouses with missing fields returns 400" $([ "$BAD_WH" = "400" ] && echo 0 || echo 1)

BAD_PROD=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${BASE_URL}/products" \
  -H "Content-Type: application/json" \
  -d '{"name":"No SKU"}')
check "POST /products with missing sku returns 400" $([ "$BAD_PROD" = "400" ] && echo 0 || echo 1)

BAD_INTAKE=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${BASE_URL}/inventory/intake" \
  -H "Content-Type: application/json" \
  -d '{"product_id":"fake","shelf_id":"fake","quantity":10}')
check "POST /inventory/intake with non-existent product returns 404" $([ "$BAD_INTAKE" = "404" ] && echo 0 || echo 1)

# ─── Summary ─────────────────────────────────────────────────────────────────
echo ""
echo -e "${YELLOW}==========================================${NC}"
TOTAL=$((PASS + FAIL))
echo -e "  Results: ${GREEN}${PASS} passed${NC} / ${RED}${FAIL} failed${NC} / ${TOTAL} total"
echo -e "${YELLOW}==========================================${NC}"
echo ""

if [ "$FAIL" -gt 0 ]; then
  exit 1
fi

exit 0

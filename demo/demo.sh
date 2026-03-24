#!/bin/bash
set -e

echo "=== Banking Pipeline Demo ==="
echo ""

# Clean up any previous state
rm -rf shared/ 2>/dev/null || true

# 1. Start API server in background
echo "Starting API server on port 3000..."
PORT=3000 npm run api > /tmp/api-demo.log 2>&1 &
API_PID=$!
sleep 3

# Check if server started successfully
if ! curl -s http://localhost:3000/health > /dev/null 2>&1; then
  echo "ERROR: API server failed to start"
  cat /tmp/api-demo.log
  exit 1
fi

echo "✓ API server running"
echo ""

# 2. Submit 3 test transactions
echo "Submitting 3 test transactions..."
echo ""

TXN1=$(curl -s -X POST http://localhost:3000/api/transactions \
  -H "Content-Type: application/json" \
  -d '{
    "amount": "1500.00",
    "currency": "USD",
    "source_account": "ACC-1001",
    "destination_account": "ACC-2001",
    "timestamp": "2024-01-15T10:30:00Z",
    "metadata": {"country": "US", "channel": "api"},
    "description": "Normal transaction"
  }' | jq -r '.tracking_id')

echo "  ✓ TXN1: $TXN1 (Normal: \$1,500 USD)"

TXN2=$(curl -s -X POST http://localhost:3000/api/transactions \
  -H "Content-Type: application/json" \
  -d '{
    "amount": "25000.00",
    "currency": "USD",
    "source_account": "ACC-1002",
    "destination_account": "ACC-2002",
    "timestamp": "2024-01-15T03:15:00Z",
    "metadata": {"country": "US", "channel": "api"},
    "description": "High value at unusual hour"
  }' | jq -r '.tracking_id')

echo "  ✓ TXN2: $TXN2 (High-value: \$25,000 USD at 03:15 UTC)"

TXN3=$(curl -s -X POST http://localhost:3000/api/transactions \
  -H "Content-Type: application/json" \
  -d '{
    "amount": "200.00",
    "currency": "XYZ",
    "source_account": "ACC-1003",
    "destination_account": "ACC-2003",
    "timestamp": "2024-01-15T14:00:00Z",
    "metadata": {"country": "US", "channel": "api"},
    "description": "Invalid currency"
  }' | jq -r '.tracking_id')

echo "  ✓ TXN3: $TXN3 (Invalid currency: XYZ)"
echo ""

# 3. Run pipeline
echo "Running pipeline to process transactions..."
npm run pipeline > /tmp/pipeline-demo.log 2>&1
echo "✓ Pipeline complete"
echo ""

# 4. Fetch results
echo "Fetching results..."
RESULTS=$(curl -s http://localhost:3000/api/results)
echo ""

# Display detailed results
echo "Transaction Results:"
echo "─────────────────────────────────────────────────────"
echo "$RESULTS" | jq -r '.[] | "  \(.transaction_id): \(.status | ascii_upcase)\n    Amount: $\(.amount) \(.currency)\n    Risk: \(.fraud_risk_level)\n    Rejection: \(.rejection_reason // "none")"'
echo ""

# 5. Summary statistics
APPROVED=$(echo "$RESULTS" | jq '[.[] | select(.status == "validated")] | length')
REJECTED=$(echo "$RESULTS" | jq '[.[] | select(.status == "rejected")] | length')
FLAGGED=$(echo "$RESULTS" | jq '[.[] | select(.fraud_risk_level == "HIGH")] | length')

echo "─────────────────────────────────────────────────────"
echo "Summary:"
echo "  Approved:  $APPROVED"
echo "  Rejected:  $REJECTED"
echo "  Flagged:   $FLAGGED"
echo ""

# 6. Check alerts generated
ALERTS=$(find shared/alerts/ -name "*.json" 2>/dev/null | wc -l)
echo "Alerts Generated: $ALERTS"
echo ""

# 7. Stop server
kill $API_PID 2>/dev/null || true
sleep 1

echo "=== Demo Complete ==="

# REST API Gateway Documentation

## Overview

The Banking Pipeline REST API provides HTTP access to submit transactions and retrieve processing results. The API writes transactions to the file-based pipeline for asynchronous processing.

**Base URL:** `http://localhost:3000`

## Endpoints

### Health Check
**GET /health**

Check if API server is running.

**Response (200 OK):**
```json
{
  "status": "ok"
}
```

---

### Submit Transaction
**POST /api/transactions**

Submit a single transaction for processing through the pipeline.

**Request Headers:**
```
Content-Type: application/json
```

**Request Body:**
```json
{
  "amount": "1500.00",
  "currency": "USD",
  "source_account": "ACC-1001",
  "destination_account": "ACC-2001",
  "timestamp": "2024-01-15T10:30:00Z",
  "metadata": {
    "country": "US",
    "channel": "api"
  },
  "description": "Optional transaction description",
  "transaction_type": "transfer"
}
```

**Required Fields:**
- `amount` (string): Transaction amount in decimal format
- `currency` (string): ISO 4217 currency code (USD, EUR, GBP, JPY, CAD, AUD, CHF, CNY)
- `source_account` (string): Account ID for source
- `destination_account` (string): Account ID for destination
- `timestamp` (string): ISO 8601 timestamp
- `metadata` (object): Must include `country` and `channel` fields

**Response (201 Created):**
```json
{
  "tracking_id": "TXN-API-7f00e6cb",
  "status": "accepted"
}
```

**Response (400 Bad Request):**
```json
{
  "error": "Missing required field: currency"
}
```

**Example (cURL):**
```bash
curl -X POST http://localhost:3000/api/transactions \
  -H "Content-Type: application/json" \
  -d '{
    "amount": "1500.00",
    "currency": "USD",
    "source_account": "ACC-1001",
    "destination_account": "ACC-2001",
    "timestamp": "2024-01-15T10:30:00Z",
    "metadata": {"country": "US", "channel": "api"}
  }'
```

---

### Get Transaction Status
**GET /api/transactions/{id}/status**

Retrieve the processing status and details for a specific transaction.

**Path Parameters:**
- `id` (string): Transaction tracking ID (e.g., `TXN-API-7f00e6cb`)

**Response (200 OK - Processed):**
```json
{
  "transaction_id": "TXN-API-7f00e6cb",
  "status": "validated",
  "details": {
    "transaction_id": "TXN-API-7f00e6cb",
    "amount": "1500.00",
    "currency": "USD",
    "status": "validated",
    "fraud_risk_score": 0,
    "fraud_risk_level": "LOW",
    "processed_at": "2024-01-15T10:35:22Z"
  }
}
```

**Response (200 OK - Pending):**
```json
{
  "transaction_id": "TXN-API-7f00e6cb",
  "status": "pending"
}
```

**Response (404 Not Found):**
```json
{
  "error": "Transaction not found",
  "transaction_id": "TXN-API-invalid"
}
```

**Example (cURL):**
```bash
curl http://localhost:3000/api/transactions/TXN-API-7f00e6cb/status | jq
```

---

### Get All Results
**GET /api/results**

List all processed transactions from the pipeline.

**Response (200 OK):**
```json
[
  {
    "transaction_id": "TXN-API-7f00e6cb",
    "status": "validated",
    "fraud_risk_level": "LOW",
    "fraud_risk_score": 0,
    "amount": "1500.00",
    "currency": "USD",
    "rejection_reason": null
  },
  {
    "transaction_id": "TXN001",
    "status": "validated",
    "fraud_risk_level": "MEDIUM",
    "fraud_risk_score": 3,
    "amount": "25000.00",
    "currency": "USD",
    "rejection_reason": null
  }
]
```

**Example (cURL):**
```bash
curl http://localhost:3000/api/results | jq
```

---

## HTTP Status Codes

| Code | Meaning |
|------|---------|
| 200 | Success (GET) |
| 201 | Resource created (POST) |
| 400 | Bad request (missing/invalid fields) |
| 404 | Transaction not found |
| 500 | Server error |

## Data Flow

1. **Submit via API** → Transaction written to `shared/input/`
2. **Pipeline Processing** → Agents process through `shared/output/` → `shared/processing/` → `shared/results/`
3. **Query Results** → Read from `shared/results/` via GET endpoints

## Transaction Statuses

- **pending**: Transaction submitted, awaiting pipeline processing
- **validated**: Transaction passed validation (may have fraud risk)
- **rejected**: Transaction failed validation (see `rejection_reason`)

## Fraud Risk Levels

- **LOW**: Score 0-2 (minimal risk)
- **MEDIUM**: Score 3-6 (moderate risk, may require review)
- **HIGH**: Score 7+ (high risk, flagged for immediate review)
- **N/A**: Rejected transactions (no fraud analysis performed)

## Rejection Reasons

- `MISSING_FIELD`: Required transaction field is empty/missing
- `NEGATIVE_AMOUNT`: Amount is negative
- `INVALID_CURRENCY`: Currency not in allowed list

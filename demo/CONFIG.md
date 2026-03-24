# Business Rules Configuration

## Overview

All business rules and thresholds are externalized in `config/rules.json`. Update this file to change pipeline behavior without modifying code.

**Config File:** `config/rules.json`

## Configuration Structure

### Fraud Detection Rules

Controls how transactions are scored for fraud risk.

```json
{
  "fraud_detection": {
    "high_value_threshold": 10000,
    "very_high_value_threshold": 50000,
    "high_value_points": 3,
    "very_high_value_points": 7,
    "unusual_hours_start": 2,
    "unusual_hours_end": 5,
    "unusual_hours_points": 2,
    "cross_border_points": 1,
    "risk_thresholds": {
      "low_max": 2,
      "medium_max": 6,
      "high_min": 7
    }
  }
}
```

**Parameters:**

| Parameter | Default | Meaning |
|-----------|---------|---------|
| `high_value_threshold` | 10000 | Amount above which to add `high_value_points` |
| `very_high_value_threshold` | 50000 | Amount above which to add `very_high_value_points` (overrides high_value) |
| `high_value_points` | 3 | Points added for amounts above `high_value_threshold` |
| `very_high_value_points` | 7 | Points added for amounts above `very_high_value_threshold` |
| `unusual_hours_start` | 2 | Start hour (UTC) of unusual time window (24-hour format) |
| `unusual_hours_end` | 5 | End hour (UTC) of unusual time window |
| `unusual_hours_points` | 2 | Points added for transactions during unusual hours |
| `cross_border_points` | 1 | Points added for non-US destinations |
| `risk_thresholds.low_max` | 2 | Maximum score for LOW risk |
| `risk_thresholds.medium_max` | 6 | Maximum score for MEDIUM risk |
| `risk_thresholds.high_min` | 7 | Minimum score for HIGH risk |

**Example: Increase fraud sensitivity**
```json
{
  "fraud_detection": {
    "high_value_threshold": 5000,
    "very_high_value_points": 10,
    ...
  }
}
```

---

### Compliance Rules

Controls currency validation and AML reporting.

```json
{
  "compliance": {
    "blocked_currencies": ["XYZ"],
    "valid_currencies": ["USD", "EUR", "GBP", "JPY", "CAD", "AUD", "CHF", "CNY"],
    "aml_reporting_threshold": 10000
  }
}
```

**Parameters:**

| Parameter | Meaning |
|-----------|---------|
| `blocked_currencies` | List of currency codes to reject (for future use) |
| `valid_currencies` | List of allowed ISO 4217 currency codes |
| `aml_reporting_threshold` | Amount above which to flag for AML reporting |

**Example: Add a new currency**
```json
{
  "compliance": {
    "valid_currencies": ["USD", "EUR", "GBP", "JPY", "CAD", "AUD", "CHF", "CNY", "INR"]
  }
}
```

---

### Notification Rules

Controls which events generate alerts.

```json
{
  "notification": {
    "alert_on_rejection": true,
    "alert_on_high_risk": true,
    "alert_on_aml_threshold": true
  }
}
```

**Parameters:**

| Parameter | Meaning |
|-----------|---------|
| `alert_on_rejection` | Generate alerts for rejected transactions |
| `alert_on_high_risk` | Generate alerts for HIGH fraud risk transactions |
| `alert_on_aml_threshold` | Generate alerts when transaction exceeds AML threshold |

**Example: Disable AML alerts**
```json
{
  "notification": {
    "alert_on_aml_threshold": false
  }
}
```

---

### Validation Rules

Controls transaction validation requirements.

```json
{
  "validation": {
    "required_fields": [
      "transaction_id",
      "amount",
      "currency",
      "source_account",
      "destination_account"
    ]
  }
}
```

**Parameters:**

| Parameter | Meaning |
|-----------|---------|
| `required_fields` | Array of transaction fields that must be non-empty |

---

## Usage Examples

### Scenario 1: Stricter Fraud Detection

Lower thresholds to flag more transactions as high-risk:

```json
{
  "fraud_detection": {
    "high_value_threshold": 5000,
    "very_high_value_threshold": 25000,
    "high_value_points": 5,
    "very_high_value_points": 10,
    "risk_thresholds": {
      "low_max": 1,
      "medium_max": 4,
      "high_min": 5
    }
  }
}
```

**Effect:** $5k transactions now HIGH risk instead of MEDIUM.

---

### Scenario 2: Support Additional Currencies

Add INR (Indian Rupee) and MXN (Mexican Peso):

```json
{
  "compliance": {
    "valid_currencies": ["USD", "EUR", "GBP", "JPY", "CAD", "AUD", "CHF", "CNY", "INR", "MXN"]
  }
}
```

---

### Scenario 3: Disable Alerts

Only alert on rejections, not fraud/AML:

```json
{
  "notification": {
    "alert_on_rejection": true,
    "alert_on_high_risk": false,
    "alert_on_aml_threshold": false
  }
}
```

---

## Verifying Configuration Changes

After updating `config/rules.json`:

1. **Run the pipeline:**
   ```bash
   npm run pipeline
   ```

2. **Check if behavior changed:**
   - Examine `shared/results/` for different risk scores
   - Check `shared/alerts/` for different alert counts
   - Verify via API: `curl http://localhost:3000/api/results | jq`

**Example:** If you change `high_value_threshold` from 10000 to 5000:
- Before: $9,999 transaction = LOW risk
- After: $9,999 transaction = MEDIUM risk (no code changes needed!)

---

## Default Values

The default config balances security and usability:

- Flags transactions over $50k as HIGH risk
- Flags $10-50k as MEDIUM risk
- Alerts on rejections and high-risk transactions
- AML reports on $10k+ transactions
- Allows standard ISO currencies (USD, EUR, GBP, JPY, CAD, AUD, CHF, CNY)

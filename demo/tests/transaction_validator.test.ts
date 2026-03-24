import { processMessage } from '../agents/transaction_validator';
import { TransactionData, RulesConfig } from '../types';

describe('Transaction Validator', () => {
  const mockConfig: RulesConfig = {
    fraud_detection: {
      high_value_threshold: 10000,
      very_high_value_threshold: 50000,
      high_value_points: 3,
      very_high_value_points: 7,
      unusual_hours_start: 2,
      unusual_hours_end: 5,
      unusual_hours_points: 2,
      cross_border_points: 1,
      risk_thresholds: {
        low_max: 2,
        medium_max: 6,
        high_min: 7,
      },
    },
    compliance: {
      blocked_currencies: ['XYZ'],
      valid_currencies: ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'CHF', 'CNY'],
      aml_reporting_threshold: 10000,
    },
    notification: {
      alert_on_rejection: true,
      alert_on_high_risk: true,
      alert_on_aml_threshold: true,
    },
    validation: {
      required_fields: ['transaction_id', 'amount', 'currency', 'source_account', 'destination_account'],
    },
  };

  const validTransaction: TransactionData = {
    transaction_id: 'TXN001',
    timestamp: '2026-03-16T09:00:00Z',
    source_account: 'ACC-1001',
    destination_account: 'ACC-2001',
    amount: '1500.00',
    currency: 'USD',
    transaction_type: 'transfer',
    description: 'Monthly rent payment',
    metadata: {
      channel: 'online',
      country: 'US',
    },
  };

  test('should validate a valid transaction', () => {
    const result = processMessage(validTransaction, mockConfig);
    expect(result.status).toBe('validated');
    expect(result.rejection_reason).toBeUndefined();
  });

  test('should reject transactions with negative amounts', () => {
    const transaction = {
      ...validTransaction,
      transaction_id: 'TXN007',
      amount: '-100.00',
    };
    const result = processMessage(transaction, mockConfig);
    expect(result.status).toBe('rejected');
    expect(result.rejection_reason).toBe('NEGATIVE_AMOUNT');
  });

  test('should reject transactions with invalid currency (TXN006)', () => {
    const transaction = {
      ...validTransaction,
      transaction_id: 'TXN006',
      currency: 'XYZ',
    };
    const result = processMessage(transaction, mockConfig);
    expect(result.status).toBe('rejected');
    expect(result.rejection_reason).toBe('INVALID_CURRENCY');
  });

  test('should accept valid currencies', () => {
    const currencies = ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'CHF', 'CNY'];
    for (const currency of currencies) {
      const transaction = { ...validTransaction, currency };
      const result = processMessage(transaction, mockConfig);
      expect(result.status).toBe('validated');
    }
  });

  test('should reject transactions with missing transaction_id', () => {
    const transaction = { ...validTransaction, transaction_id: '' };
    const result = processMessage(transaction, mockConfig);
    expect(result.status).toBe('rejected');
    expect(result.rejection_reason).toBe('MISSING_FIELD');
  });

  test('should reject transactions with missing amount', () => {
    const transaction = { ...validTransaction, amount: '' };
    const result = processMessage(transaction, mockConfig);
    expect(result.status).toBe('rejected');
    expect(result.rejection_reason).toBe('MISSING_FIELD');
  });

  test('should reject transactions with missing currency', () => {
    const transaction = { ...validTransaction, currency: '' };
    const result = processMessage(transaction, mockConfig);
    expect(result.status).toBe('rejected');
    expect(result.rejection_reason).toBe('MISSING_FIELD');
  });

  test('should reject transactions with missing source_account', () => {
    const transaction = { ...validTransaction, source_account: '' };
    const result = processMessage(transaction, mockConfig);
    expect(result.status).toBe('rejected');
    expect(result.rejection_reason).toBe('MISSING_FIELD');
  });

  test('should reject transactions with missing destination_account', () => {
    const transaction = { ...validTransaction, destination_account: '' };
    const result = processMessage(transaction, mockConfig);
    expect(result.status).toBe('rejected');
    expect(result.rejection_reason).toBe('MISSING_FIELD');
  });

  test('should handle zero amount as valid', () => {
    const transaction = { ...validTransaction, amount: '0.00' };
    const result = processMessage(transaction, mockConfig);
    expect(result.status).toBe('validated');
  });

  test('should preserve all transaction data in result', () => {
    const result = processMessage(validTransaction, mockConfig);
    expect(result.transaction_id).toBe(validTransaction.transaction_id);
    expect(result.amount).toBe(validTransaction.amount);
    expect(result.currency).toBe(validTransaction.currency);
    expect(result.source_account).toBe(validTransaction.source_account);
    expect(result.destination_account).toBe(validTransaction.destination_account);
  });

  test('should handle large valid amounts', () => {
    const transaction = { ...validTransaction, amount: '999999999.99' };
    const result = processMessage(transaction, mockConfig);
    expect(result.status).toBe('validated');
  });

  test('should be case-insensitive for currency codes', () => {
    const transaction = { ...validTransaction, currency: 'usd' };
    const result = processMessage(transaction, mockConfig);
    // Note: the actual implementation converts to uppercase, so this should validate
    expect(result.status).toBe('validated');
  });

  test('should reject when transaction_id is undefined', () => {
    const transaction: any = { ...validTransaction };
    delete transaction.transaction_id;
    const result = processMessage(transaction, mockConfig);
    expect(result.status).toBe('rejected');
    expect(result.rejection_reason).toBe('MISSING_FIELD');
  });

  test('should reject when amount is undefined', () => {
    const transaction: any = { ...validTransaction };
    delete transaction.amount;
    const result = processMessage(transaction, mockConfig);
    expect(result.status).toBe('rejected');
    expect(result.rejection_reason).toBe('MISSING_FIELD');
  });

  test('should reject when currency is undefined', () => {
    const transaction: any = { ...validTransaction };
    delete transaction.currency;
    const result = processMessage(transaction, mockConfig);
    expect(result.status).toBe('rejected');
    expect(result.rejection_reason).toBe('MISSING_FIELD');
  });

  test('should reject when source_account is undefined', () => {
    const transaction: any = { ...validTransaction };
    delete transaction.source_account;
    const result = processMessage(transaction, mockConfig);
    expect(result.status).toBe('rejected');
    expect(result.rejection_reason).toBe('MISSING_FIELD');
  });

  test('should reject when destination_account is undefined', () => {
    const transaction: any = { ...validTransaction };
    delete transaction.destination_account;
    const result = processMessage(transaction, mockConfig);
    expect(result.status).toBe('rejected');
    expect(result.rejection_reason).toBe('MISSING_FIELD');
  });

  test('should validate lowercase currency', () => {
    const transaction = { ...validTransaction, currency: 'eur' };
    const result = processMessage(transaction, mockConfig);
    expect(result.status).toBe('validated');
  });

  test('should validate mixed case currency', () => {
    const transaction = { ...validTransaction, currency: 'GbP' };
    const result = processMessage(transaction, mockConfig);
    expect(result.status).toBe('validated');
  });
});

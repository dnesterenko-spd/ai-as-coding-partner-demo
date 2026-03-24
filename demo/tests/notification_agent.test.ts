import { processMessage } from '../agents/notification_agent';
import { ScoredResult, Message, RulesConfig } from '../types';

describe('Notification Agent', () => {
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

  const baseScoredResult: ScoredResult = {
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
    status: 'validated',
    fraud_risk_score: 0,
    fraud_risk_level: 'LOW',
  };

  const createMessage = (data: ScoredResult): Message<ScoredResult> => ({
    message_id: '123',
    timestamp: new Date().toISOString(),
    source_agent: 'fraud_detector',
    target_agent: 'notification_agent',
    message_type: 'transaction',
    data,
  });

  test('should generate alert for rejected transaction', () => {
    const transaction: ScoredResult = {
      ...baseScoredResult,
      transaction_id: 'TXN006',
      status: 'rejected',
      rejection_reason: 'INVALID_CURRENCY',
      fraud_risk_level: 'N/A',
    };
    const message = createMessage(transaction);
    const alert = processMessage(message, mockConfig);

    expect(alert).not.toBeNull();
    expect(alert?.alert_type).toBe('REJECTION');
    expect(alert?.alert_reason).toContain('INVALID_CURRENCY');
    expect(alert?.alert_generated_at).toBeDefined();
  });

  test('should generate alert for high-risk transaction', () => {
    const transaction: ScoredResult = {
      ...baseScoredResult,
      transaction_id: 'TXN005',
      amount: '75000.00',
      fraud_risk_score: 7,
      fraud_risk_level: 'HIGH',
    };
    const message = createMessage(transaction);
    const alert = processMessage(message, mockConfig);

    expect(alert).not.toBeNull();
    expect(alert?.alert_type).toBe('HIGH_RISK');
    expect(alert?.alert_reason).toContain('High fraud risk');
    expect(alert?.alert_reason).toContain('score: 7');
  });

  test('should generate alert for AML threshold exceeded', () => {
    const transaction: ScoredResult = {
      ...baseScoredResult,
      transaction_id: 'TXN002',
      amount: '25000.00',
      fraud_risk_score: 3,
      fraud_risk_level: 'MEDIUM',
    };
    const message = createMessage(transaction);
    const alert = processMessage(message, mockConfig);

    expect(alert).not.toBeNull();
    expect(alert?.alert_type).toBe('AML_THRESHOLD');
    expect(alert?.alert_reason).toContain('AML reporting threshold');
    expect(alert?.alert_reason).toContain('$10000');
  });

  test('should not generate alert for low-value, low-risk transaction', () => {
    const message = createMessage(baseScoredResult);
    const alert = processMessage(message, mockConfig);

    expect(alert).toBeNull();
  });

  test('should not generate alert for medium-risk below AML threshold', () => {
    const transaction: ScoredResult = {
      ...baseScoredResult,
      amount: '5000.00',
      fraud_risk_score: 3,
      fraud_risk_level: 'MEDIUM',
    };
    const message = createMessage(transaction);
    const alert = processMessage(message, mockConfig);

    expect(alert).toBeNull();
  });

  test('should prioritize rejection alert over high risk', () => {
    const transaction: ScoredResult = {
      ...baseScoredResult,
      status: 'rejected',
      rejection_reason: 'NEGATIVE_AMOUNT',
      fraud_risk_score: 10,
      fraud_risk_level: 'HIGH',
    };
    const message = createMessage(transaction);
    const alert = processMessage(message, mockConfig);

    expect(alert).not.toBeNull();
    expect(alert?.alert_type).toBe('REJECTION');
  });

  test('should prioritize high risk over AML threshold', () => {
    const transaction: ScoredResult = {
      ...baseScoredResult,
      amount: '100000.00',
      fraud_risk_score: 7,
      fraud_risk_level: 'HIGH',
    };
    const message = createMessage(transaction);
    const alert = processMessage(message, mockConfig);

    expect(alert).not.toBeNull();
    expect(alert?.alert_type).toBe('HIGH_RISK');
  });

  test('should respect config to disable rejection alerts', () => {
    const disabledConfig = {
      ...mockConfig,
      notification: {
        ...mockConfig.notification,
        alert_on_rejection: false,
      },
    };
    const transaction: ScoredResult = {
      ...baseScoredResult,
      status: 'rejected',
      rejection_reason: 'INVALID_CURRENCY',
    };
    const message = createMessage(transaction);
    const alert = processMessage(message, disabledConfig);

    expect(alert).toBeNull();
  });

  test('should respect config to disable high-risk alerts', () => {
    const disabledConfig = {
      ...mockConfig,
      notification: {
        ...mockConfig.notification,
        alert_on_high_risk: false,
        alert_on_aml_threshold: false, // Also disable AML to avoid overlap
      },
    };
    const transaction: ScoredResult = {
      ...baseScoredResult,
      amount: '75000.00',
      fraud_risk_score: 7,
      fraud_risk_level: 'HIGH',
    };
    const message = createMessage(transaction);
    const alert = processMessage(message, disabledConfig);

    expect(alert).toBeNull();
  });

  test('should respect config to disable AML alerts', () => {
    const disabledConfig = {
      ...mockConfig,
      notification: {
        ...mockConfig.notification,
        alert_on_aml_threshold: false,
      },
    };
    const transaction: ScoredResult = {
      ...baseScoredResult,
      amount: '25000.00',
      fraud_risk_score: 3,
      fraud_risk_level: 'MEDIUM',
    };
    const message = createMessage(transaction);
    const alert = processMessage(message, disabledConfig);

    expect(alert).toBeNull();
  });

  test('should preserve all transaction data in alert', () => {
    const transaction: ScoredResult = {
      ...baseScoredResult,
      transaction_id: 'TXN999',
      fraud_risk_score: 7,
      fraud_risk_level: 'HIGH',
    };
    const message = createMessage(transaction);
    const alert = processMessage(message, mockConfig);

    expect(alert).not.toBeNull();
    expect(alert?.transaction_id).toBe('TXN999');
    expect(alert?.amount).toBe(baseScoredResult.amount);
    expect(alert?.fraud_risk_score).toBe(7);
    expect(alert?.fraud_risk_level).toBe('HIGH');
  });

  test('should handle edge case at exactly AML threshold', () => {
    const transaction: ScoredResult = {
      ...baseScoredResult,
      amount: '10000.00',
      fraud_risk_score: 0,
      fraud_risk_level: 'LOW',
    };
    const message = createMessage(transaction);
    const alert = processMessage(message, mockConfig);

    expect(alert).toBeNull();
  });

  test('should alert when amount exceeds AML threshold by $0.01', () => {
    const transaction: ScoredResult = {
      ...baseScoredResult,
      amount: '10000.01',
      fraud_risk_score: 0,
      fraud_risk_level: 'LOW',
    };
    const message = createMessage(transaction);
    const alert = processMessage(message, mockConfig);

    expect(alert).not.toBeNull();
    expect(alert?.alert_type).toBe('AML_THRESHOLD');
  });
});

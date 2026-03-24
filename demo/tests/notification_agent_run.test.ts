import { runNotificationAgent } from '../agents/notification_agent';
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { loadConfig } from '../config/loader';

jest.mock('node:fs/promises');
jest.mock('../config/loader', () => ({
  loadConfig: jest.fn(),
  clearConfigCache: jest.fn(),
}));

const mockedReaddir = readdir as jest.MockedFunction<typeof readdir>;
const mockedReadFile = readFile as jest.MockedFunction<typeof readFile>;
const mockedWriteFile = writeFile as jest.MockedFunction<typeof writeFile>;
const mockedMkdir = mkdir as jest.MockedFunction<typeof mkdir>;
const mockedLoadConfig = loadConfig as jest.MockedFunction<typeof loadConfig>;

describe('Notification Agent - runNotificationAgent', () => {
  const processingDir = path.join(process.cwd(), 'shared', 'processing');
  const alertsDir = path.join(process.cwd(), 'shared', 'alerts');

  const mockConfig = {
    fraud_detection: {
      high_value_threshold: 10000,
      very_high_value_threshold: 50000,
      high_value_points: 3,
      very_high_value_points: 7,
      unusual_hours_start: 2,
      unusual_hours_end: 5,
      unusual_hours_points: 2,
      cross_border_points: 1,
      risk_thresholds: { low_max: 2, medium_max: 6, high_min: 7 },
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

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'log').mockImplementation();
    jest.spyOn(console, 'error').mockImplementation();
    mockedLoadConfig.mockResolvedValue(mockConfig as any);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('should process scored transactions and generate alerts', async () => {
    const highRiskMessage = {
      message_id: 'msg1',
      timestamp: '2026-03-22T10:00:00Z',
      source_agent: 'fraud_detector',
      target_agent: 'notification_agent',
      message_type: 'transaction',
      data: {
        transaction_id: 'TXN001',
        timestamp: '2026-03-16T09:00:00Z',
        source_account: 'ACC-1001',
        destination_account: 'ACC-2001',
        amount: '75000.00',
        currency: 'USD',
        transaction_type: 'wire_transfer',
        description: 'High value',
        metadata: { channel: 'api', country: 'US' },
        status: 'validated',
        fraud_risk_score: 7,
        fraud_risk_level: 'HIGH',
      },
    };

    mockedReaddir.mockResolvedValue(['txn1.json'] as any);
    mockedReadFile.mockResolvedValue(JSON.stringify(highRiskMessage));
    mockedMkdir.mockResolvedValue(undefined);
    mockedWriteFile.mockResolvedValue(undefined);

    await runNotificationAgent();

    expect(mockedMkdir).toHaveBeenCalledWith(alertsDir, { recursive: true });
    expect(mockedReaddir).toHaveBeenCalledWith(processingDir);
    expect(mockedReadFile).toHaveBeenCalled();
    expect(mockedWriteFile).toHaveBeenCalled();
  });

  test('should handle empty processing directory', async () => {
    mockedReaddir.mockResolvedValue([] as any);
    mockedMkdir.mockResolvedValue(undefined);

    await runNotificationAgent();

    expect(mockedReaddir).toHaveBeenCalledWith(processingDir);
    expect(mockedReadFile).not.toHaveBeenCalled();
  });

  test('should handle file read errors gracefully', async () => {
    mockedReaddir.mockResolvedValue(['txn1.json', 'txn2.json'] as any);
    mockedReadFile.mockRejectedValueOnce(new Error('Read error')).mockResolvedValueOnce('{}');
    mockedMkdir.mockResolvedValue(undefined);
    mockedWriteFile.mockResolvedValue(undefined);

    await runNotificationAgent();

    expect(mockedReadFile).toHaveBeenCalledTimes(2);
  });

  test('should handle malformed JSON gracefully', async () => {
    mockedReaddir.mockResolvedValue(['txn1.json'] as any);
    mockedReadFile.mockResolvedValue('invalid json{]');
    mockedMkdir.mockResolvedValue(undefined);

    await runNotificationAgent();

    expect(mockedReadFile).toHaveBeenCalled();
    expect(mockedWriteFile).not.toHaveBeenCalled();
  });

  test('should exit with code 1 on directory read error', async () => {
    const mockExit = jest.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    mockedReaddir.mockRejectedValue(new Error('Directory error'));

    await runNotificationAgent();

    expect(mockExit).toHaveBeenCalledWith(1);
    mockExit.mockRestore();
  });

  test('should generate alerts for multiple transactions', async () => {
    const rejectedMsg = {
      message_id: 'msg1',
      timestamp: '2026-03-22T10:00:00Z',
      source_agent: 'fraud_detector',
      target_agent: 'notification_agent',
      message_type: 'transaction',
      data: {
        transaction_id: 'TXN001',
        timestamp: '2026-03-16T09:00:00Z',
        source_account: 'ACC-1001',
        destination_account: 'ACC-2001',
        amount: '500.00',
        currency: 'XYZ',
        transaction_type: 'transfer',
        description: 'Test',
        metadata: { channel: 'api', country: 'US' },
        status: 'rejected',
        rejection_reason: 'INVALID_CURRENCY',
        fraud_risk_score: 0,
        fraud_risk_level: 'N/A',
      },
    };

    const amlMsg = {
      message_id: 'msg2',
      timestamp: '2026-03-22T10:00:00Z',
      source_agent: 'fraud_detector',
      target_agent: 'notification_agent',
      message_type: 'transaction',
      data: {
        transaction_id: 'TXN002',
        timestamp: '2026-03-16T09:00:00Z',
        source_account: 'ACC-1002',
        destination_account: 'ACC-2002',
        amount: '15000.00',
        currency: 'USD',
        transaction_type: 'transfer',
        description: 'Test',
        metadata: { channel: 'api', country: 'US' },
        status: 'validated',
        fraud_risk_score: 1,
        fraud_risk_level: 'LOW',
      },
    };

    mockedReaddir.mockResolvedValue(['txn1.json', 'txn2.json'] as any);
    mockedReadFile.mockResolvedValueOnce(JSON.stringify(rejectedMsg)).mockResolvedValueOnce(JSON.stringify(amlMsg));
    mockedMkdir.mockResolvedValue(undefined);
    mockedWriteFile.mockResolvedValue(undefined);

    await runNotificationAgent();

    expect(mockedWriteFile).toHaveBeenCalledTimes(2);
  });

  test('should handle writeFile errors gracefully', async () => {
    const msg = {
      message_id: 'msg1',
      timestamp: '2026-03-22T10:00:00Z',
      source_agent: 'fraud_detector',
      target_agent: 'notification_agent',
      message_type: 'transaction',
      data: {
        transaction_id: 'TXN001',
        timestamp: '2026-03-16T09:00:00Z',
        source_account: 'ACC-1001',
        destination_account: 'ACC-2001',
        amount: '75000.00',
        currency: 'USD',
        transaction_type: 'transfer',
        description: 'Test',
        metadata: { channel: 'api', country: 'US' },
        status: 'validated',
        fraud_risk_score: 7,
        fraud_risk_level: 'HIGH',
      },
    };

    mockedReaddir.mockResolvedValue(['txn1.json'] as any);
    mockedReadFile.mockResolvedValue(JSON.stringify(msg));
    mockedMkdir.mockResolvedValue(undefined);
    mockedWriteFile.mockRejectedValue(new Error('Write error'));

    await runNotificationAgent();

    expect(mockedWriteFile).toHaveBeenCalled();
  });

  test('should skip transactions that dont generate alerts', async () => {
    const lowRiskMsg = {
      message_id: 'msg1',
      timestamp: '2026-03-22T10:00:00Z',
      source_agent: 'fraud_detector',
      target_agent: 'notification_agent',
      message_type: 'transaction',
      data: {
        transaction_id: 'TXN001',
        timestamp: '2026-03-16T09:00:00Z',
        source_account: 'ACC-1001',
        destination_account: 'ACC-2001',
        amount: '500.00',
        currency: 'USD',
        transaction_type: 'transfer',
        description: 'Test',
        metadata: { channel: 'api', country: 'US' },
        status: 'validated',
        fraud_risk_score: 0,
        fraud_risk_level: 'LOW',
      },
    };

    mockedReaddir.mockResolvedValue(['txn1.json'] as any);
    mockedReadFile.mockResolvedValue(JSON.stringify(lowRiskMsg));
    mockedMkdir.mockResolvedValue(undefined);

    await runNotificationAgent();

    expect(mockedReadFile).toHaveBeenCalled();
    expect(mockedWriteFile).not.toHaveBeenCalled();
  });
});

import { loadConfig, clearConfigCache, RulesConfig } from '../config/loader';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';

describe('Config Loader', () => {
  const configDir = path.join(process.cwd(), 'config');
  const configPath = path.join(configDir, 'rules.json');
  let originalConfig: string;

  beforeAll(async () => {
    // Backup original config if it exists
    try {
      originalConfig = await readFile(configPath, { encoding: 'utf8' });
    } catch {
      originalConfig = '';
    }
  });

  beforeEach(() => {
    clearConfigCache();
  });

  afterAll(async () => {
    // Restore original config
    if (originalConfig) {
      await writeFile(configPath, originalConfig);
    }
    clearConfigCache();
  });

  it('should load config from rules.json', async () => {
    const config = await loadConfig();

    expect(config).toBeDefined();
    expect(config.fraud_detection).toBeDefined();
    expect(config.compliance).toBeDefined();
    expect(config.notification).toBeDefined();
    expect(config.validation).toBeDefined();
  });

  it('should have correct fraud detection thresholds', async () => {
    const config = await loadConfig();

    expect(config.fraud_detection.high_value_threshold).toBe(10000);
    expect(config.fraud_detection.very_high_value_threshold).toBe(50000);
    expect(config.fraud_detection.high_value_points).toBe(3);
    expect(config.fraud_detection.very_high_value_points).toBe(7);
    expect(config.fraud_detection.unusual_hours_start).toBe(2);
    expect(config.fraud_detection.unusual_hours_end).toBe(5);
    expect(config.fraud_detection.unusual_hours_points).toBe(2);
    expect(config.fraud_detection.cross_border_points).toBe(1);
  });

  it('should have correct risk thresholds', async () => {
    const config = await loadConfig();

    expect(config.fraud_detection.risk_thresholds.low_max).toBe(2);
    expect(config.fraud_detection.risk_thresholds.medium_max).toBe(6);
    expect(config.fraud_detection.risk_thresholds.high_min).toBe(7);
  });

  it('should have correct compliance rules', async () => {
    const config = await loadConfig();

    expect(config.compliance.blocked_currencies).toContain('XYZ');
    expect(config.compliance.valid_currencies).toContain('USD');
    expect(config.compliance.valid_currencies).toContain('EUR');
    expect(config.compliance.aml_reporting_threshold).toBe(10000);
  });

  it('should have correct notification settings', async () => {
    const config = await loadConfig();

    expect(config.notification.alert_on_rejection).toBe(true);
    expect(config.notification.alert_on_high_risk).toBe(true);
    expect(config.notification.alert_on_aml_threshold).toBe(true);
  });

  it('should have correct validation rules', async () => {
    const config = await loadConfig();

    expect(config.validation.required_fields).toContain('transaction_id');
    expect(config.validation.required_fields).toContain('amount');
    expect(config.validation.required_fields).toContain('currency');
    expect(config.validation.required_fields).toContain('source_account');
    expect(config.validation.required_fields).toContain('destination_account');
  });

  it('should cache config after first load', async () => {
    const config1 = await loadConfig();
    const config2 = await loadConfig();

    expect(config1).toBe(config2); // Same object reference
  });

  it('should clear cache when clearConfigCache is called', async () => {
    const config1 = await loadConfig();
    clearConfigCache();
    const config2 = await loadConfig();

    expect(config1).not.toBe(config2); // Different object references
    expect(config1).toEqual(config2); // But same values
  });

  it('should throw error if config file is missing', async () => {
    clearConfigCache();

    // Temporarily rename config file
    const tempPath = path.join(configDir, 'rules.json.backup');
    await writeFile(tempPath, await readFile(configPath));
    await rm(configPath);

    await expect(loadConfig()).rejects.toThrow();

    // Restore config
    await writeFile(configPath, await readFile(tempPath));
    await rm(tempPath);
  });

  it('should throw error if config file has invalid JSON', async () => {
    clearConfigCache();

    // Temporarily write invalid JSON
    const originalContent = await readFile(configPath, { encoding: 'utf8' });
    await writeFile(configPath, 'invalid json{]');

    await expect(loadConfig()).rejects.toThrow();

    // Restore config
    await writeFile(configPath, originalContent);
  });
});

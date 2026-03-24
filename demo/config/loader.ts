import { readFile } from 'node:fs/promises';
import path from 'node:path';

export interface RulesConfig {
  fraud_detection: {
    high_value_threshold: number;
    very_high_value_threshold: number;
    high_value_points: number;
    very_high_value_points: number;
    unusual_hours_start: number;
    unusual_hours_end: number;
    unusual_hours_points: number;
    cross_border_points: number;
    risk_thresholds: {
      low_max: number;
      medium_max: number;
      high_min: number;
    };
  };
  compliance: {
    blocked_currencies: string[];
    valid_currencies: string[];
    aml_reporting_threshold: number;
  };
  notification: {
    alert_on_rejection: boolean;
    alert_on_high_risk: boolean;
    alert_on_aml_threshold: boolean;
  };
  validation: {
    required_fields: string[];
  };
}

let cachedConfig: RulesConfig | null = null;

export async function loadConfig(): Promise<RulesConfig> {
  if (cachedConfig) {
    return cachedConfig;
  }

  const configPath = path.join(process.cwd(), 'config', 'rules.json');
  const content = await readFile(configPath, { encoding: 'utf8' });
  cachedConfig = JSON.parse(content) as RulesConfig;
  return cachedConfig;
}

export function clearConfigCache(): void {
  cachedConfig = null;
}

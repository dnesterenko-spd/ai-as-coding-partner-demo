import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { Decimal } from 'decimal.js';
import { v4 as uuidv4 } from 'uuid';
import {
  ScoredResult,
  Message,
  getISOTimestamp,
  RulesConfig,
} from '../types';
import { loadConfig } from '../config/loader';

interface AlertData extends ScoredResult {
  alert_type: 'REJECTION' | 'HIGH_RISK' | 'AML_THRESHOLD';
  alert_reason: string;
  alert_generated_at: string;
}

interface AlertMessage extends Message {
  data: AlertData;
}

export function processMessage(message: Message<ScoredResult>, config: RulesConfig): AlertData | null {
  const data = message.data;
  const amount = new Decimal(data.amount);

  // Alert on rejected transactions
  if (config.notification.alert_on_rejection && data.status === 'rejected') {
    return {
      ...data,
      alert_type: 'REJECTION',
      alert_reason: `Transaction rejected: ${data.rejection_reason}`,
      alert_generated_at: getISOTimestamp(),
    };
  }

  // Alert on high-risk transactions
  if (config.notification.alert_on_high_risk && data.fraud_risk_level === 'HIGH') {
    return {
      ...data,
      alert_type: 'HIGH_RISK',
      alert_reason: `High fraud risk detected (score: ${data.fraud_risk_score})`,
      alert_generated_at: getISOTimestamp(),
    };
  }

  // Alert on AML threshold exceeded
  if (
    config.notification.alert_on_aml_threshold &&
    data.status === 'validated' &&
    amount.greaterThan(new Decimal(config.compliance.aml_reporting_threshold))
  ) {
    return {
      ...data,
      alert_type: 'AML_THRESHOLD',
      alert_reason: `Transaction exceeds AML reporting threshold of $${config.compliance.aml_reporting_threshold}`,
      alert_generated_at: getISOTimestamp(),
    };
  }

  return null;
}

export async function runNotificationAgent(): Promise<void> {
  const processingDir = path.join(process.cwd(), 'shared', 'processing');
  const alertsDir = path.join(process.cwd(), 'shared', 'alerts');

  try {
    // Load configuration
    const config = await loadConfig();

    // Ensure alerts directory exists
    await mkdir(alertsDir, { recursive: true });

    // Read all scored messages from processing directory
    const files = await readdir(processingDir);
    const jsonFiles = files.filter((f) => f.endsWith('.json'));

    console.log(`[${getISOTimestamp()}] [notification_agent] Processing ${jsonFiles.length} transactions for alerts`);

    let alertCount = 0;

    for (const file of jsonFiles) {
      const inputPath = path.join(processingDir, file);

      try {
        // Read scored message
        const content = await readFile(inputPath, { encoding: 'utf8' });
        const message: Message<ScoredResult> = JSON.parse(content);

        // Check if alert should be generated
        const alertData = processMessage(message, config);

        if (alertData) {
          alertCount++;
          const transactionId = alertData.transaction_id;

          console.log(
            `[${getISOTimestamp()}] [notification_agent] ${transactionId} → ALERT: ${alertData.alert_type}`
          );

          // Write alert message
          const alertMessage: AlertMessage = {
            message_id: uuidv4(),
            timestamp: getISOTimestamp(),
            source_agent: 'notification_agent',
            target_agent: 'monitoring_system',
            message_type: 'alert',
            data: alertData,
          };

          const alertPath = path.join(alertsDir, `${transactionId}_alert.json`);
          await writeFile(alertPath, JSON.stringify(alertMessage, null, 2));
        }
      } catch (error) {
        console.error(`Error processing ${file}:`, error instanceof Error ? error.message : error);
      }
    }

    console.log(`[${getISOTimestamp()}] [notification_agent] Generated ${alertCount} alert(s)`);
  } catch (error) {
    console.error('Notification agent error:', error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

// Run if called directly
/* istanbul ignore if */
if (require.main === module) {
  runNotificationAgent();
}

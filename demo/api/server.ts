import express, { Request, Response, NextFunction } from 'express';
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { v4 as uuidv4 } from 'uuid';
import { TransactionData, Message, getISOTimestamp } from '../types';

const app = express();
app.use(express.json());

// Health check endpoint
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

// POST /api/transactions - Submit transaction
app.post('/api/transactions', async (req: Request, res: Response): Promise<void> => {
  try {
    const txnData = req.body;

    // Validate required fields
    const requiredFields = ['amount', 'currency', 'source_account', 'destination_account', 'timestamp', 'metadata'];
    for (const field of requiredFields) {
      if (!txnData[field]) {
        res.status(400).json({ error: `Missing required field: ${field}` });
        return;
      }
    }

    // Generate tracking ID
    const tracking_id = `TXN-API-${uuidv4().slice(0, 8)}`;

    // Create transaction with tracking ID
    const transaction: TransactionData = {
      transaction_id: tracking_id,
      timestamp: txnData.timestamp,
      source_account: txnData.source_account,
      destination_account: txnData.destination_account,
      amount: txnData.amount,
      currency: txnData.currency,
      transaction_type: txnData.transaction_type || 'transfer',
      description: txnData.description || '',
      metadata: txnData.metadata,
    };

    // Create message wrapper
    const message: Message<TransactionData> = {
      message_id: uuidv4(),
      timestamp: getISOTimestamp(),
      source_agent: 'api_gateway',
      target_agent: 'transaction_validator',
      message_type: 'transaction',
      data: transaction,
    };

    // Ensure input directory exists
    const inputDir = path.join(process.cwd(), 'shared', 'input');
    await mkdir(inputDir, { recursive: true });

    // Write to shared/input
    const outputPath = path.join(inputDir, `${tracking_id}.json`);
    await writeFile(outputPath, JSON.stringify(message, null, 2));

    console.log(`[${getISOTimestamp()}] [api_gateway] Transaction ${tracking_id} accepted`);

    res.status(201).json({ tracking_id, status: 'accepted' });
  } catch (error) {
    console.error('Error processing transaction:', error);
    res.status(400).json({ error: 'Invalid transaction data' });
  }
});

// GET /api/transactions/:id/status - Check transaction status
app.get('/api/transactions/:id/status', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Check if transaction is in results (processed)
    const resultsDir = path.join(process.cwd(), 'shared', 'results');
    const resultPath = path.join(resultsDir, `${id}.json`);

    try {
      const content = await readFile(resultPath, { encoding: 'utf8' });
      const message = JSON.parse(content);

      res.json({
        transaction_id: id,
        status: message.data.status || 'completed',
        details: message.data,
      });
      return;
    } catch (resultError) {
      // Not in results, check if pending (in input)
      const inputDir = path.join(process.cwd(), 'shared', 'input');
      const inputPath = path.join(inputDir, `${id}.json`);

      try {
        await readFile(inputPath);
        res.json({ transaction_id: id, status: 'pending' });
        return;
      } catch (inputError) {
        // Not found anywhere
        res.status(404).json({
          error: 'Transaction not found',
          transaction_id: id,
        });
        return;
      }
    }
  } catch (error) {
    console.error('Error checking transaction status:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/results - List all processed results
app.get('/api/results', async (_req: Request, res: Response) => {
  try {
    const resultsDir = path.join(process.cwd(), 'shared', 'results');

    try {
      const files = await readdir(resultsDir);
      const jsonFiles = files.filter(f => f.endsWith('.json') && f !== 'pipeline_summary.json');

      const results = await Promise.all(
        jsonFiles.map(async (file) => {
          const content = await readFile(path.join(resultsDir, file), 'utf8');
          const message = JSON.parse(content);
          const data = message.data;

          return {
            transaction_id: data.transaction_id,
            status: data.status,
            fraud_risk_level: data.fraud_risk_level,
            fraud_risk_score: data.fraud_risk_score,
            amount: data.amount,
            currency: data.currency,
            rejection_reason: data.rejection_reason,
          };
        })
      );

      res.json(results);
    } catch (dirError) {
      // Directory doesn't exist or is empty
      res.json([]);
    }
  } catch (error) {
    console.error('Error fetching results:', error);
    res.status(500).json({ error: 'Failed to fetch results' });
  }
});

// Error handling middleware
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 3000;

// Only start server if running directly (not in tests)
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`[${getISOTimestamp()}] [api_gateway] API server running on http://localhost:${PORT}`);
  });
}

export default app;

import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db';
import { ok, badRequest } from '../lib/response';
import { validate } from '../middleware/validate';

const router = Router();

const setValueSchema = z.object({ key: z.string().min(1), value: z.string().min(1) });

router.get('/', async (_req, res) => {
  try {
    const rows = await getDb().getAll<{ key: string; value: string }>(
      `SELECT key, value FROM settings ORDER BY key`
    );
    ok(res, rows);
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.put('/:key', validate(z.object({ value: z.string().min(1) })), async (req, res) => {
  try {
    const data = (req as any).body as { value: string };
    const rows = await getDb().runAll(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [req.params.key, data.value]
    );
    ok(res, { updated: req.params.key, value: data.value, changes: rows.changes });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

export default router;

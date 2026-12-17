import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db';
import { ok, badRequest, notFound } from '../lib/response';
import { validate } from '../middleware/validate';

const router = Router();

const resourceSchema = z.object({
  title: z.string().min(1),
  description: z.string().default(''),
  category: z.string().default(''),
  technology: z.string().default(''),
  url: z.string().default(''),
  file_path: z.string().default(''),
  phase_id: z.number().int().optional(),
  topic_id: z.number().int().optional(),
  notes: z.string().default(''),
});

router.get('/', async (req, res) => {
  try {
    const { search, category } = req.query as any;
    let sql = `SELECT r.*, p.name AS phase_name, t.name AS topic_name
               FROM resources r
               LEFT JOIN study_phases p ON r.phase_id = p.id
               LEFT JOIN study_topics t ON r.topic_id = t.id
               WHERE 1=1`;
    const params: any[] = [];
    if (search) {
      sql += ` AND (r.title LIKE ? OR r.description LIKE ? OR r.technology LIKE ?)`;
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (category) {
      sql += ` AND r.category = ?`;
      params.push(category);
    }
    sql += ` ORDER BY r.created_at DESC`;
    const rows = await getDb().getAll(sql, params);
    ok(res, rows);
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.post('/', validate(resourceSchema), async (req, res) => {
  try {
    const data = (req as any).body as { title: string; description: string; category: string; technology: string; url: string; file_path: string; phase_id?: number; topic_id?: number; notes: string };
    await getDb().runAll(
      `INSERT INTO resources (title, description, category, technology, url, file_path, phase_id, topic_id, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [data.title, data.description, data.category, data.technology, data.url, data.file_path, data.phase_id ?? null, data.topic_id ?? null, data.notes]
    );
    ok(res, { success: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.put('/:id', validate(resourceSchema), async (req, res) => {
  try {
    const data = (req as any).body as { title: string; description: string; category: string; technology: string; url: string; file_path: string; phase_id?: number; topic_id?: number; notes: string };
    await getDb().runAll(
      `UPDATE resources SET title=?, description=?, category=?, technology=?, url=?, file_path=?, phase_id=?, topic_id=?, notes=?, updated_at=datetime('now') WHERE id = ?`,
      [data.title, data.description, data.category, data.technology, data.url, data.file_path, data.phase_id ?? null, data.topic_id ?? null, data.notes, Number(req.params.id)]
    );
    ok(res, { updated: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const exists = await getDb().getOne<{ id: number }>(`SELECT id FROM resources WHERE id = ?`, [Number(req.params.id)]);
    if (!exists) return notFound(res, 'Recurso não encontrado');
    await getDb().runAll(`DELETE FROM resources WHERE id = ?`, [Number(req.params.id)]);
    ok(res, { deleted: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

export default router;
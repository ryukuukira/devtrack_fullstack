import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db';
import { ok, badRequest, notFound } from '../lib/response';
import { validate } from '../middleware/validate';

const router = Router();

const journalEntrySchema = z.object({
  title: z.string().min(1),
  content: z.string().min(1),
  markdown: z.string().optional(),
  phase_id: z.number().int().optional(),
  topic_id: z.number().int().optional(),
  session_id: z.number().int().optional(),
  technologies: z.array(z.string()).optional(),
  created_at: z.string().optional().default(() => new Date().toISOString()),
});

router.get('/', async (req, res) => {
  try {
    const { search, phase_id, topic_id, technology, from, to } = req.query as any;
    let sql = `SELECT j.*, p.name AS phase_name, t.name AS topic_name, s.description AS session_desc, s.started_at, s.ended_at, s.duration_seconds
               FROM study_journal j
               LEFT JOIN study_phases p ON j.phase_id = p.id
               LEFT JOIN study_topics t ON j.topic_id = t.id
               LEFT JOIN study_sessions s ON j.session_id = s.id
               WHERE 1=1`;
    const params: any[] = [];

    if (search) {
      sql += ` AND (j.title LIKE ? OR j.content LIKE ? OR j.markdown LIKE ?)`;
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (phase_id) {
      sql += ` AND j.phase_id = ?`;
      params.push(phase_id);
    }
    if (topic_id) {
      sql += ` AND j.topic_id = ?`;
      params.push(topic_id);
    }
    if (technology) {
      sql += ` AND j.technologies LIKE ?`;
      params.push(`%${technology}%`);
    }
    if (from) {
      sql += ` AND j.created_at >= ?`;
      params.push(from);
    }
    if (to) {
      sql += ` AND j.created_at <= ?`;
      params.push(to);
    }
    sql += ` ORDER BY j.created_at DESC`;

    const rows = await getDb().getAll(sql, params);
    ok(res, rows);
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.get('/:id', async (req, res) => {
  try {
    const row = await getDb().getOne<any>(
      `SELECT j.*, p.name AS phase_name, t.name AS topic_name
       FROM study_journal j
       LEFT JOIN study_phases p ON j.phase_id = p.id
       LEFT JOIN study_topics t ON j.topic_id = t.id
       WHERE j.id = ?`,
      [Number(req.params.id)]
    );
    if (!row) return notFound(res, 'Registro não encontrado');
    ok(res, row);
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.post('/', validate(journalEntrySchema), async (req, res) => {
  try {
    const data = (req as any).body as { title: string; content: string; markdown?: string; phase_id?: number; topic_id?: number; session_id?: number; technologies?: string[]; created_at: string };
    await getDb().runAll(
      `INSERT INTO study_journal (title, content, markdown, phase_id, topic_id, session_id, technologies, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [data.title, data.content, data.markdown ?? null, data.phase_id ?? null, data.topic_id ?? null, data.session_id ?? null, JSON.stringify(data.technologies ?? []), data.created_at]
    );
    ok(res, { success: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.put('/:id', validate(journalEntrySchema), async (req, res) => {
  try {
    const data = (req as any).body as { title: string; content: string; markdown?: string; phase_id?: number; topic_id?: number; session_id?: number; technologies?: string[] };
    await getDb().runAll(
      `UPDATE study_journal SET title=?, content=?, markdown=?, phase_id=?, topic_id=?, session_id=?, technologies=?, updated_at=datetime('now')
       WHERE id = ?`,
      [data.title, data.content, data.markdown ?? null, data.phase_id ?? null, data.topic_id ?? null, data.session_id ?? null, data.technologies ?? null, Number(req.params.id)]
    );
    ok(res, { updated: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const exists = await getDb().getOne<{ id: number }>(`SELECT id FROM study_journal WHERE id = ?`, [Number(req.params.id)]);
    if (!exists) return notFound(res, 'Registro não encontrado');
    await getDb().runAll(`DELETE FROM study_journal WHERE id = ?`, [Number(req.params.id)]);
    ok(res, { deleted: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

export default router;
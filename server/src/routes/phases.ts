import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db';
import { ok, badRequest, notFound } from '../lib/response';
import { validate } from '../middleware/validate';

const router = Router();

const phaseSchema = z.object({
  name: z.string().min(1),
  description: z.string().default(''),
  objective: z.string().default(''),
  priority: z.coerce.number().int().min(1).max(5).default(3),
});

const topicSchema = z.object({
  name: z.string().min(1),
  status: z.enum(['nao_iniciado', 'em_andamento', 'em_revisao', 'concluido']).default('nao_iniciado'),
  description: z.string().default(''),
});

const statusSchema = z.object({ status: z.enum(['nao_iniciado', 'em_andamento', 'em_revisao', 'concluido']) });
const reorderSchema = z.object({ direction: z.enum(['up', 'down']) });

function progressPercent(completed: number, total: number) {
  if (total === 0) return 0;
  return Math.round((completed / total) * 100);
}

async function getPhasesWithTopics(db: ReturnType<typeof getDb>) {
  const phases = await db.getAll<{
    id: number; name: string; description: string; objective: string;
    priority: number; sort_order: number;
  }>(`SELECT * FROM study_phases ORDER BY sort_order ASC, id ASC`);

  const topics = await db.getAll<{
    id: number; phase_id: number; name: string; status: string;
    description: string; sort_order: number;
  }>(`SELECT * FROM study_topics ORDER BY phase_id ASC, sort_order ASC, id ASC`);

  return phases.map((p) => {
    const t = topics.filter((tp) => tp.phase_id === p.id);
    const completed = t.filter((x) => x.status === 'concluido').length;
    const percent = progressPercent(completed, t.length);
    return {
      ...p,
      topics: t.map((x) => ({ ...x })),
      totalTopics: t.length,
      completedTopics: completed,
      progressPercent: percent,
    };
  });
}

router.get('/', async (_req, res) => {
  try {
    ok(res, await getPhasesWithTopics(getDb()));
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.post('/', validate(phaseSchema), async (req, res) => {
  try {
    const data = (req as any).body as { name: string; description: string; objective: string; priority: number };
    const maxOrder = await dbMaxOrder(getDb());
    const info = await getDb().getOne<{ id: number }>(
      `INSERT INTO study_phases (name, description, objective, priority, sort_order)
       VALUES (?, ?, ?, ?, ?) RETURNING id`,
      [data.name, data.description, data.objective, data.priority, maxOrder + 1]
    );
    ok(res, { ...data, id: info?.id });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

async function dbMaxOrder(db: ReturnType<typeof getDb>): Promise<number> {
  const row = await db.getOne<{ maxOrder: number | null }>(
    `SELECT MAX(sort_order) AS maxOrder FROM study_phases`
  );
  return row?.maxOrder ?? 0;
}

router.get('/:id', async (req, res) => {
  try {
    const phases = await getPhasesWithTopics(getDb());
    const p = phases.find((x) => x.id === Number(req.params.id));
    if (!p) return notFound(res, 'Fase não encontrada');
    ok(res, p);
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.put('/:id', validate(phaseSchema), async (req, res) => {
  try {
    const data = (req as any).body as { name: string; description: string; objective: string; priority: number };
    const exists = await getDb().getOne<{ id: number }>(
      `SELECT id FROM study_phases WHERE id = ?`,
      [Number(req.params.id)]
    );
    if (!exists) return notFound(res, 'Fase não encontrada');
    await getDb().runAll(
      `UPDATE study_phases SET name=?, description=?, objective=?, priority=?, updated_at=datetime('now') WHERE id=?`,
      [data.name, data.description, data.objective, data.priority, Number(req.params.id)]
    );
    ok(res, { ...data, id: Number(req.params.id) });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const exists = await getDb().getOne<{ id: number }>(
      `SELECT id FROM study_phases WHERE id = ?`,
      [Number(req.params.id)]
    );
    if (!exists) return notFound(res, 'Fase não encontrada');
    await getDb().runAll(`DELETE FROM study_phases WHERE id = ?`, [Number(req.params.id)]);
    ok(res, { deleted: Number(req.params.id) });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

// --- Topics ---

router.post('/:phaseId/topics', validate(topicSchema), async (req, res) => {
  try {
    const phaseId = Number(req.params.phaseId);
    const data = (req as any).body as { name: string; status: string; description: string };
    const phaseExists = await getDb().getOne<{ id: number }>(
      `SELECT id FROM study_phases WHERE id = ?`,
      [phaseId]
    );
    if (!phaseExists) return notFound(res, 'Fase não encontrada');
    const maxOrder = await topicMaxOrder(getDb(), phaseId);
    const info = await getDb().getOne<{ id: number }>(
      `INSERT INTO study_topics (phase_id, name, status, description, sort_order)
       VALUES (?, ?, ?, ?, ?) RETURNING id`,
      [phaseId, data.name, data.status, data.description, maxOrder + 1]
    );
    ok(res, { ...data, id: info?.id, phaseId });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

async function topicMaxOrder(db: ReturnType<typeof getDb>, phaseId: number): Promise<number> {
  const row = await db.getOne<{ maxOrder: number | null }>(
    `SELECT MAX(sort_order) AS maxOrder FROM study_topics WHERE phase_id = ?`,
    [phaseId]
  );
  return row?.maxOrder ?? 0;
}

router.put('/topics/:id', validate(topicSchema), async (req, res) => {
  try {
    const data = (req as any).body as { name: string; status: string; description: string };
    const exists = await getDb().getOne<{ id: number }>(
      `SELECT id FROM study_topics WHERE id = ?`,
      [Number(req.params.id)]
    );
    if (!exists) return notFound(res, 'Assunto não encontrado');
    await getDb().runAll(
      `UPDATE study_topics SET name=?, status=?, description=?, updated_at=datetime('now') WHERE id=?`,
      [data.name, data.status, data.description, Number(req.params.id)]
    );
    ok(res, { ...data, id: Number(req.params.id) });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.patch('/topics/:id/status', validate(statusSchema), async (req, res) => {
  try {
    const data = (req as any).body as { status: string };
    const exists = await getDb().getOne<{ id: number }>(
      `SELECT id FROM study_topics WHERE id = ?`,
      [Number(req.params.id)]
    );
    if (!exists) return notFound(res, 'Assunto não encontrado');
    await getDb().runAll(
      `UPDATE study_topics SET status=?, updated_at=datetime('now') WHERE id=?`,
      [data.status, Number(req.params.id)]
    );
    ok(res, { id: Number(req.params.id), status: data.status });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.delete('/topics/:id', async (req, res) => {
  try {
    const exists = await getDb().getOne<{ id: number }>(
      `SELECT id FROM study_topics WHERE id = ?`,
      [Number(req.params.id)]
    );
    if (!exists) return notFound(res, 'Assunto não encontrado');
    await getDb().runAll(`DELETE FROM study_topics WHERE id = ?`, [Number(req.params.id)]);
    ok(res, { deleted: Number(req.params.id) });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.post('/topics/:id/reorder', validate(reorderSchema), async (req, res) => {
  try {
    const data = (req as any).body as { direction: 'up' | 'down' };
    const topicId = Number(req.params.id);
    const topic = await getDb().getOne<{ id: number; phase_id: number; sort_order: number }>(
      `SELECT * FROM study_topics WHERE id = ?`,
      [topicId]
    );
    if (!topic) return notFound(res, 'Assunto não encontrado');

    const others = await getDb().getAll<{ id: number; sort_order: number }>(
      `SELECT id, sort_order FROM study_topics WHERE phase_id = ? ORDER BY sort_order ASC`,
      [topic.phase_id]
    );
    const idx = others.findIndex((x) => x.id === topicId);
    if (idx < 0) return notFound(res, 'Assunto não encontrado');

    let targetIdx = idx;
    if (data.direction === 'up' && idx > 0) targetIdx = idx - 1;
    else if (data.direction === 'down' && idx < others.length - 1) targetIdx = idx + 1;
    else return ok(res, { reordered: false });

    const target = others[targetIdx];
    await getDb().runAll(`UPDATE study_topics SET sort_order = ? WHERE id = ?`, [target.sort_order, topicId]);
    await getDb().runAll(`UPDATE study_topics SET sort_order = ? WHERE id = ?`, [topic.sort_order, target.id]);
    ok(res, { reordered: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

export default router;

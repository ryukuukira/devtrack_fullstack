import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db';
import { ok, badRequest, notFound } from '../lib/response';
import { validate } from '../middleware/validate';

const router = Router();

const projectSchema = z.object({
  name: z.string().min(1),
  description: z.string().default(''),
  objective: z.string().default(''),
  technologies: z.array(z.string()).optional(),
  status: z.enum(['planejado', 'em_andamento', 'pausado', 'concluido']).default('planejado'),
  start_date: z.string().optional().nullable(),
  end_date: z.string().optional().nullable(),
  github_link: z.string().default(''),
  publish_link: z.string().default(''),
  phase_id: z.number().int().optional(),
  notes: z.string().default(''),
});

const taskSchema = z.object({ title: z.string().min(1) });
const taskUpdateSchema = z.object({ completed: z.coerce.number().int().min(0).max(1) });

// --- Projects ---

router.get('/', async (req, res) => {
  try {
    const status = req.query.status as string | undefined;
    let sql = `SELECT pr.*, p.name AS phase_name
               FROM projects pr
               LEFT JOIN study_phases p ON pr.phase_id = p.id
               WHERE 1=1`;
    const params: any[] = [];
    if (status) {
      sql += ` AND pr.status = ?`;
      params.push(status);
    }
    sql += ` ORDER BY pr.created_at DESC`;
    const projects = await getDb().getAll(sql, params);
    // attach tasks
    for (const pr of projects) {
      pr.tasks = await getDb().getAll(
        `SELECT * FROM project_tasks WHERE project_id = ? ORDER BY sort_order`,
        [pr.id]
      );
      pr.technologies = JSON.parse(pr.technologies || '[]');
    }
    ok(res, projects);
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.post('/', validate(projectSchema), async (req, res) => {
  try {
    const data = (req as any).body as { name: string; description: string; objective: string; technologies?: string[]; status: string; start_date?: string; end_date?: string; github_link: string; publish_link: string; phase_id?: number; notes: string };
    await getDb().runAll(
      `INSERT INTO projects (name, description, objective, technologies, status, start_date, end_date, github_link, publish_link, phase_id, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [data.name, data.description, data.objective, JSON.stringify(data.technologies ?? []), data.status, data.start_date ?? null, data.end_date ?? null, data.github_link, data.publish_link, data.phase_id ?? null, data.notes]
    );
    ok(res, { success: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.get('/:id', async (req, res) => {
  try {
    const project = await getDb().getOne<any>(
      `SELECT pr.*, p.name AS phase_name
       FROM projects pr
       LEFT JOIN study_phases p ON pr.phase_id = p.id
       WHERE pr.id = ?`,
      [Number(req.params.id)]
    );
    if (!project) return notFound(res, 'Projeto não encontrado');
    project.tasks = await getDb().getAll(
      `SELECT * FROM project_tasks WHERE project_id = ? ORDER BY sort_order`,
      [project.id]
    );
    project.technologies = JSON.parse(project.technologies || '[]');
    ok(res, project);
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.put('/:id', validate(projectSchema), async (req, res) => {
  try {
    const data = (req as any).body as { name: string; description: string; objective: string; technologies?: string[]; status: string; start_date?: string; end_date?: string; github_link: string; publish_link: string; phase_id?: number; notes: string };
    await getDb().runAll(
      `UPDATE projects SET name=?, description=?, objective=?, technologies=?, status=?, start_date=?, end_date=?, github_link=?, publish_link=?, phase_id=?, notes=?, updated_at=datetime('now')
       WHERE id = ?`,
      [data.name, data.description, data.objective, JSON.stringify(data.technologies ?? []), data.status, data.start_date ?? null, data.end_date ?? null, data.github_link, data.publish_link, data.phase_id ?? null, data.notes, Number(req.params.id)]
    );
    ok(res, { updated: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const exists = await getDb().getOne<{ id: number }>(`SELECT id FROM projects WHERE id = ?`, [Number(req.params.id)]);
    if (!exists) return notFound(res, 'Projeto não encontrado');
    await getDb().runAll(`DELETE FROM projects WHERE id = ?`, [Number(req.params.id)]);
    ok(res, { deleted: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

// --- Tasks ---

router.post('/:projectId/tasks', validate(taskSchema), async (req, res) => {
  try {
    const data = (req as any).body as { title: string };
    const maxOrder = await taskMaxOrder(getDb(), Number(req.params.projectId));
    await getDb().runAll(
      `INSERT INTO project_tasks (project_id, title, sort_order) VALUES (?, ?, ?)`,
      [Number(req.params.projectId), data.title, maxOrder + 1]
    );
    ok(res, { success: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

async function taskMaxOrder(db: ReturnType<typeof getDb>, projectId: number): Promise<number> {
  const row = await db.getOne<{ maxOrder: number | null }>(
    `SELECT MAX(sort_order) AS maxOrder FROM project_tasks WHERE project_id = ?`,
    [projectId]
  );
  return row?.maxOrder ?? 0;
}

router.put('/project_tasks/:id', validate(taskUpdateSchema), async (req, res) => {
  try {
    const data = (req as any).body as { completed: 0 | 1 };
    await getDb().runAll(
      `UPDATE project_tasks SET completed = ? WHERE id = ?`,
      [data.completed, Number(req.params.id)]
    );
    ok(res, { updated: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.delete('/project_tasks/:id', async (req, res) => {
  try {
    await getDb().runAll(`DELETE FROM project_tasks WHERE id = ?`, [Number(req.params.id)]);
    ok(res, { deleted: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

export default router;
import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db';
import { ok, badRequest, notFound } from '../lib/response';
import { validate } from '../middleware/validate';

const router = Router();

function nowISO(): string {
  return new Date().toISOString();
}

function diffSeconds(startISO: string, endISO: string): number {
  const start = new Date(startISO).getTime();
  const end = new Date(endISO).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.max(0, Math.floor((end - start) / 1000));
}

/**
 * Estados da sessão:
 *  - is_active = 1                => em execução
 *  - is_active = 0, ended_at NULL  => pausada (pode ser retomada)
 *  - is_active = 0, ended_at FULL  => finalizada
 */

router.get('/', async (_req, res) => {
  try {
    const rows = await getDb().getAll(`
      SELECT s.*, p.name AS phase_name, t.name AS topic_name
      FROM study_sessions s
      LEFT JOIN study_phases p ON s.phase_id = p.id
      LEFT JOIN study_topics t ON s.topic_id = t.id
      ORDER BY s.started_at DESC
    `);
    ok(res, rows);
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.post(
  '/',
  validate(
    z.object({
      phase_id: z.number().int().optional(),
      topic_id: z.number().int().optional(),
      description: z.string().default(''),
    })
  ),
  async (req, res) => {
    try {
      const data = (req as any).body as { phase_id?: number; topic_id?: number; description: string };
      const started = nowISO();
      await getDb().runAll(
        `INSERT INTO study_sessions (phase_id, topic_id, description, started_at, segment_started_at, is_active, duration_seconds)
         VALUES (?, ?, ?, ?, ?, 1, 0)`,
        [data.phase_id ?? null, data.topic_id ?? null, data.description, started, started]
      );
      ok(res, { started, is_active: true });
    } catch (err: any) {
      badRequest(res, err.message);
    }
  }
);

router.post('/:id/pause', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const row = await getDb().getOne<{ is_active: number; segment_started_at: string | null; ended_at: string | null }>(
      `SELECT is_active, segment_started_at, ended_at FROM study_sessions WHERE id = ?`,
      [id]
    );
    if (!row) return notFound(res, 'Sessão não encontrada');
    if (row.is_active !== 1) return badRequest(res, 'Sessão já está pausada');
    if (row.ended_at) return badRequest(res, 'Sessão já foi finalizada');
    const ended = nowISO();
    const dur = diffSeconds(row.segment_started_at ?? ended, ended);
    await getDb().runAll(
      `UPDATE study_sessions
       SET is_active = 0, segment_started_at = NULL, duration_seconds = duration_seconds + ?
       WHERE id = ?`,
      [dur, id]
    );
    ok(res, { paused: true, durationAdded: dur });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.post('/:id/resume', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const row = await getDb().getOne<{ is_active: number; ended_at: string | null }>(
      `SELECT is_active, ended_at FROM study_sessions WHERE id = ?`,
      [id]
    );
    if (!row) return notFound(res, 'Sessão não encontrada');
    if (row.is_active === 1) return badRequest(res, 'Sessão já está ativa');
    if (row.ended_at) return badRequest(res, 'Sessão finalizada não pode ser retomada');
    await getDb().runAll(
      `UPDATE study_sessions SET is_active = 1, segment_started_at = ? WHERE id = ?`,
      [nowISO(), id]
    );
    ok(res, { resumed: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.post('/:id/stop', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const row = await getDb().getOne<{ is_active: number; segment_started_at: string | null; ended_at: string | null }>(
      `SELECT is_active, segment_started_at, ended_at FROM study_sessions WHERE id = ?`,
      [id]
    );
    if (!row) return notFound(res, 'Sessão não encontrada');
    if (row.ended_at) return ok(res, { alreadyStopped: true });
    const ended = nowISO();
    let dur = 0;
    if (row.is_active === 1) {
      dur = diffSeconds(row.segment_started_at ?? ended, ended);
    }
    await getDb().runAll(
      `UPDATE study_sessions
       SET is_active = 0, segment_started_at = NULL, ended_at = ?, duration_seconds = duration_seconds + ?
       WHERE id = ?`,
      [ended, dur, id]
    );
    ok(res, { stopped: true, durationSeconds: dur });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.post(
  '/:id/complete',
  validate(
    z.object({
      createJournalEntry: z.boolean().default(false),
      title: z.string().default('').optional(),
      content: z.string().default('').optional(),
    })
  ),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      const data = (req as any).body as { createJournalEntry: boolean; title?: string; content?: string };
      const row = await getDb().getOne<{ is_active: number; segment_started_at: string | null; ended_at: string | null }>(
        `SELECT is_active, segment_started_at, ended_at FROM study_sessions WHERE id = ?`,
        [id]
      );
      if (!row) return notFound(res, 'Sessão não encontrada');
      let dur = 0;
      if (!row.ended_at) {
        const ended = nowISO();
        dur = row.is_active === 1 ? diffSeconds(row.segment_started_at ?? ended, ended) : 0;
        await getDb().runAll(
          `UPDATE study_sessions
           SET is_active = 0, segment_started_at = NULL, ended_at = ?, duration_seconds = duration_seconds + ?
           WHERE id = ?`,
          [ended, dur, id]
        );
      }
      let journalCreated = false;
      if (data.createJournalEntry) {
        const sess = await getDb().getOne<{ phase_id?: number; topic_id?: number; description: string; duration_seconds: number }>(
          `SELECT phase_id, topic_id, description, duration_seconds FROM study_sessions WHERE id = ?`,
          [id]
        );
        const title = data.title || `Sessão de estudo - ${new Date().toLocaleDateString('pt-BR')}`;
        const content = data.content || `## O QUE ESTUDEI:\n${sess?.description || '—'}\n\n## TEMPO:\n${sess?.duration_seconds ?? 0}s`;
        await getDb().runAll(
          `INSERT INTO study_journal (title, content, phase_id, topic_id, session_id, technologies, markdown)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [title, content, sess?.phase_id ?? null, sess?.topic_id ?? null, id, JSON.stringify([]), content]
        );
        journalCreated = true;
      }
      ok(res, { stopped: true, durationSeconds: dur, journalCreated });
    } catch (err: any) {
      badRequest(res, err.message);
    }
  }
);

router.delete('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const exists = await getDb().getOne<{ id: number }>(`SELECT id FROM study_sessions WHERE id = ?`, [id]);
    if (!exists) return notFound(res, 'Sessão não encontrada');
    await getDb().runAll(`DELETE FROM study_sessions WHERE id = ?`, [id]);
    ok(res, { deleted: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

export default router;

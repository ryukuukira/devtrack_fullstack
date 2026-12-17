import { Router } from 'express';
import { getDb } from '../db';
import { ok, badRequest } from '../lib/response';

const router = Router();

// Dashboard stats
router.get('/dashboard', async (_req, res) => {
  try {
    const db = getDb();

    // Phase progress
    const phases = await db.getAll<{
      id: number; name: string; sort_order: number;
    }>(`SELECT id, name, sort_order FROM study_phases ORDER BY sort_order`);

    const topics = await db.getAll<{ id: number; phase_id: number; status: string }>(
      `SELECT id, phase_id, status FROM study_topics`
    );

    const phaseProgress = phases.map((p) => {
      const t = topics.filter((x) => x.phase_id === p.id);
      const total = t.length;
      const completed = t.filter((x) => x.status === 'concluido').length;
      const inProgress = t.filter((x) => x.status === 'em_andamento').length;
      return {
        id: p.id,
        name: p.name,
        totalTopics: total,
        completedTopics: completed,
        inProgressTopics: inProgress,
        progressPercent: total ? Math.round((completed / total) * 100) : 0,
      };
    });

    const totalTopics = topics.length;
    const completedTopics = topics.filter((x) => x.status === 'concluido').length;
    const inProgressTopics = topics.filter((x) => x.status === 'em_andamento').length;
    const notStartedTopics = topics.filter((x) => x.status === 'nao_iniciado').length;

    // Sessions time
    const sessions = await db.getAll<{
      id: number; started_at: string; ended_at: string | null;
      segment_started_at: string | null;
      duration_seconds: number; is_active: number; topic_id: number | null;
      phase_id: number | null;
    }>(`SELECT * FROM study_sessions`);

    /**
     * Duração efetiva de uma sessão:
     *  - rodando  -> tempo acumulado + segmento atual (desde segment_started_at)
     *  - pausada  -> apenas o tempo acumulado (tempo pausado não conta)
     *  - finalizada -> apenas o tempo acumulado
     */
    const effectiveDuration = (s: {
      is_active: number;
      duration_seconds: number;
      segment_started_at: string | null;
    }): number => {
      const base = Math.max(0, s.duration_seconds || 0);
      if (s.is_active === 1 && s.segment_started_at) {
        const live = Math.floor((Date.now() - new Date(s.segment_started_at).getTime()) / 1000);
        return base + Math.max(0, live);
      }
      return base;
    };

    const totalSeconds = sessions.reduce((sum, s) => sum + effectiveDuration(s), 0);

    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 86400000);
    const weekSessions = sessions.filter((s) => new Date(s.started_at) >= weekAgo);
    const weekSeconds = weekSessions.reduce((sum, s) => sum + effectiveDuration(s), 0);

    // Distinct study days (last 30 days)
    const thirtyAgo = new Date(now.getTime() - 30 * 86400000);
    const recentSessions = sessions.filter((s) => new Date(s.started_at) >= thirtyAgo);
    const studyDays = new Set(recentSessions.map((s) => new Date(s.started_at).toDateString())).size;

    const lastSession = sessions
      .filter((s) => s.is_active === 0)
      .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())[0];
    // Upcoming topics (not completed)
    const upcomingTopics = topics
      .filter((x) => x.status !== 'concluido')
      .map((x) => {
        const p = phases.find((ph) => ph.id === x.phase_id);
        return { id: x.id, phase: p?.name, status: x.status };
      })
      .slice(0, 10);

    // Active projects
    const activeProjects = await db.getAll<{ id: number; name: string; status: string }>(
      `SELECT id, name, status FROM projects WHERE status = 'em_andamento' ORDER BY created_at DESC LIMIT 5`
    );

    // Recent journal
    const recentJournal = await db.getAll<{ id: number; title: string; created_at: string }>(
      `SELECT id, title, created_at FROM study_journal ORDER BY created_at DESC LIMIT 5`
    );

    // Hours by day (last 14 days)
    const days: Record<string, number> = {};
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      days[key] = 0;
    }
    for (const s of sessions) {
      const day = new Date(s.started_at).toISOString().slice(0, 10);
      const dur = effectiveDuration(s);
      if (days[day] !== undefined) days[day] += dur;
    }
    const hoursByDay = Object.entries(days).map(([date, sec]) => ({ date, hours: +(sec / 3600).toFixed(2) }));

    // Hours by week (last 8 weeks) - chave = segunda-feira da semana (ISO)
    const mondayOf = (d: Date): Date => {
      const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const day = (copy.getDay() + 6) % 7; // 0 = segunda
      copy.setDate(copy.getDate() - day);
      return copy;
    };
    const weekKey = (d: Date): string => mondayOf(d).toISOString().slice(0, 10);

    const weeks: Record<string, number> = {};
    const weekLabels: Record<string, string> = {};
    for (let i = 7; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i * 7);
      const key = weekKey(d);
      weeks[key] = 0;
      const end = new Date(mondayOf(d));
      end.setDate(end.getDate() + 6);
      weekLabels[key] = `${mondayOf(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} - ${end.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`;
    }
    for (const s of sessions) {
      const key = weekKey(new Date(s.started_at));
      const dur = effectiveDuration(s);
      if (weeks[key] !== undefined) weeks[key] += dur;
    }
    const hoursByWeek = Object.entries(weeks).map(([week, sec]) => ({
      week,
      label: weekLabels[week] ?? week,
      hours: +(sec / 3600).toFixed(2),
    }));

    // Tech distribution from journal
    const journals = await db.getAll<{ technologies: string }>(`SELECT technologies FROM study_journal`);
    const techCounts: Record<string, number> = {};
    for (const j of journals) {
      try {
        const arr = JSON.parse(j.technologies || '[]');
        for (const t of arr) {
          techCounts[t] = (techCounts[t] || 0) + 1;
        }
      } catch {}
    }
    const techDistribution = Object.entries(techCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([tech, count]) => ({ tech, count }));

    ok(res, {
      phaseProgress,
      summary: {
        totalTopics,
        completedTopics,
        inProgressTopics,
        notStartedTopics,
        totalHours: +(totalSeconds / 3600).toFixed(1),
        weekHours: +(weekSeconds / 3600).toFixed(1),
        studyDays,
        lastSession: lastSession
          ? { started_at: lastSession.started_at, duration_seconds: effectiveDuration(lastSession) }
          : null,
      },
      upcomingTopics,
      activeProjects,
      recentJournal,
      charts: {
        hoursByDay,
        hoursByWeek,
        techDistribution,
        phaseProgress: phaseProgress.map((p) => ({ name: p.name, progress: p.progressPercent })),
      },
    });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

export default router;
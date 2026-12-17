import { useEffect, useMemo, useState } from 'react';
import { Play, Pause, Square, Trash2, Timer as TimerIcon, BookOpen, Check, Plus } from 'lucide-react';
import { api } from '@/services/api';
import { useAsync } from '@/hooks/useAsync';
import type { StudyPhase, StudySession } from '@/lib/types';
import { sessionState } from '@/lib/types';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Field, Loading, Modal } from '@/components/ui';
import { formatDateTime, formatDuration } from '@/lib/format';
import { useToast } from '@/contexts/ToastContext';

/**
 * Duração exibida de uma sessão:
 *  - rodando  -> tempo já acumulado + segmento atual (desde segment_started_at)
 *  - pausada  -> apenas o tempo acumulado (o período pausado NÃO conta)
 *  - finalizada -> apenas o tempo acumulado
 */
function elapsedOf(s: StudySession, now: number): number {
  const base = Math.max(0, s.duration_seconds || 0);
  if (s.is_active === 1 && s.segment_started_at) {
    const live = Math.floor((now - new Date(s.segment_started_at).getTime()) / 1000);
    return base + Math.max(0, live);
  }
  return base;
}

export default function Sessions() {
  const { data: sessions, loading, error, reload } = useAsync<StudySession[]>(() => api.get<StudySession[]>('/sessions'), []);
  const { data: phases } = useAsync<StudyPhase[]>(() => api.get<StudyPhase[]>('/phases'), []);
  const { notify } = useToast();

  const [description, setDescription] = useState('');
  const [phaseId, setPhaseId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [journalPrompt, setJournalPrompt] = useState<StudySession | null>(null);
  const [confirm, setConfirm] = useState<{ open: boolean; title: string; message: string; onConfirm: () => void }>({
    open: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });
  const [startFormOpen, setStartFormOpen] = useState(true);

  const list = sessions || [];

  const running = useMemo(() => list.find((s) => s.is_active === 1) ?? null, [list]);
  const paused = useMemo(
    () => list.filter((s) => s.is_active === 0 && !s.ended_at).sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())[0] ?? null,
    [list]
  );

  // Relógio local para o cronômetro (a fonte de verdade continua sendo o banco)
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);

  const elapsed = running ? elapsedOf(running, now) : paused ? elapsedOf(paused, now) : 0;

  const topics = useMemo(() => {
    const phase = (phases || []).find((p) => String(p.id) === String(phaseId));
    return phase?.topics ?? [];
  }, [phases, phaseId]);

  const start = async () => {
    try {
      await api.post('/sessions', {
        description,
        phase_id: phaseId ? Number(phaseId) : undefined,
        topic_id: topicId ? Number(topicId) : undefined,
      });
      notify('Sessão iniciada');
      setDescription('');
      setPhaseId('');
      setTopicId('');
      setStartFormOpen(false);
      setNow(Date.now());
      reload();
    } catch (err: any) {
      notify(err.message || 'Erro ao iniciar sessão', 'error');
    }
  };

  const pause = async (session: StudySession) => {
    try {
      await api.post(`/sessions/${session.id}/pause`);
      notify('Sessão pausada');
      setNow(Date.now());
      reload();
    } catch (err: any) {
      notify(err.message || 'Erro ao pausar', 'error');
    }
  };

  const resume = async (session: StudySession) => {
    try {
      await api.post(`/sessions/${session.id}/resume`);
      notify('Sessão retomada');
      setNow(Date.now());
      reload();
    } catch (err: any) {
      notify(err.message || 'Erro ao retomar', 'error');
    }
  };

  const stop = async (session: StudySession) => {
    try {
      await api.post(`/sessions/${session.id}/stop`);
      notify('Sessão finalizada');
      // Recarrega para obter a duração final exata antes de oferecer o diário
      const fresh = await api.get<StudySession[]>('/sessions');
      const updated = fresh.find((s) => s.id === session.id) ?? session;
      setJournalPrompt(updated);
      reload();
    } catch (err: any) {
      notify(err.message || 'Erro ao finalizar', 'error');
    }
  };

  const remove = (session: StudySession) => {
    setConfirm({
      open: true,
      title: 'Excluir sessão',
      message: 'Excluir este registro de sessão? O tempo estudado será removido das estatísticas.',
      onConfirm: async () => {
        try {
          await api.delete(`/sessions/${session.id}`);
          notify('Sessão excluída');
          reload();
        } catch (err: any) {
          notify(err.message || 'Erro ao excluir sessão', 'error');
        }
      },
    });
  };

  const totalSeconds = list.reduce((sum, s) => sum + elapsedOf(s, now), 0);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold tracking-tight">Sessões de Estudo</h1>
        <p className="mt-1 text-sm text-muted">Cronômetro persistente, histórico e estatísticas</p>
      </header>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex flex-col items-center py-6">
            <div className="font-mono text-5xl font-semibold tracking-tight tabular-nums">{formatDuration(elapsed)}</div>
            <p className="mt-2 text-xs text-muted">
              {running
                ? 'Sessão em andamento'
                : paused
                  ? 'Sessão pausada — o tempo pausado não é contabilizado'
                  : 'Nenhuma sessão ativa'}
              {running?.phase_name ? ` — ${running.phase_name}` : ''}
              {running?.topic_name ? ` / ${running.topic_name}` : ''}
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {running ? (
                <>
                  <Button onClick={() => pause(running)}>
                    <Pause size={15} />
                    Pausar
                  </Button>
                  <Button variant="danger" onClick={() => stop(running)}>
                    <Square size={15} />
                    Finalizar
                  </Button>
                </>
              ) : paused ? (
                <>
                  <Button variant="primary" onClick={() => resume(paused)}>
                    <Play size={15} />
                    Retomar
                  </Button>
                  <Button variant="danger" onClick={() => stop(paused)}>
                    <Square size={15} />
                    Finalizar
                  </Button>
                  <Button variant="ghost" onClick={() => remove(paused)} title="Excluir sessão pausada">
                    <Trash2 size={15} className="text-danger" />
                  </Button>
                </>
              ) : (
                <Button variant="primary" onClick={() => setStartFormOpen((v) => !v)}>
                  <Plus size={15} />
                  Iniciar sessão
                </Button>
              )}
            </div>
          </div>

          {!running && startFormOpen && (
            <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-3">
              <Field label="Fase">
                <select className="input" value={phaseId} onChange={(e) => setPhaseId(e.target.value)}>
                  <option value="">Sem fase</option>
                  {(phases || []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Assunto">
                <select className="input" value={topicId} onChange={(e) => setTopicId(e.target.value)} disabled={!phaseId}>
                  <option value="">Sem assunto</option>
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Atividade">
                <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex.: revisar async/await" />
              </Field>
              <div className="sm:col-span-3">
                <Button variant="primary" onClick={start}>
                  <Play size={15} />
                  Começar a contar
                </Button>
              </div>
            </div>
          )}

          {running && (
            <p className="border-t border-border pt-4 text-center text-[11px] text-muted">
              Sessão iniciada em {formatDateTime(running.started_at)}. O tempo é gravado no banco a cada pausa/finalização.
            </p>
          )}
        </Card>

        <div className="space-y-4">
          <Card title="Resumo">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted">Total de sessões</span>
                <span className="text-sm font-semibold">{list.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted">Tempo total</span>
                <span className="text-sm font-semibold">{formatDuration(totalSeconds)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted">Sessão rodando</span>
                <Badge tone={running ? 'success' : 'neutral'}>{running ? 'Sim' : 'Não'}</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted">Sessão pausada</span>
                <Badge tone={paused ? 'warning' : 'neutral'}>{paused ? 'Sim' : 'Não'}</Badge>
              </div>
            </div>
          </Card>

          <Card title="Atalhos">
            <ul className="space-y-2 text-xs text-muted">
              <li>• O tempo é salvo no banco: fechar o navegador não perde a sessão.</li>
              <li>• Pausar acumula o tempo; o período pausado não é contado.</li>
              <li>• Retomar continua de onde parou, sem duplicar tempo.</li>
              <li>• Ao finalizar, você pode criar um registro no diário.</li>
            </ul>
          </Card>
        </div>
      </div>

      <Card title="Histórico de sessões" padded={false}>
        {loading ? (
          <Loading />
        ) : error ? (
          <EmptyState
            title="Erro ao carregar sessões"
            description={error}
            action={
              <Button variant="primary" onClick={reload}>
                Tentar novamente
              </Button>
            }
          />
        ) : list.length === 0 ? (
          <EmptyState
            icon={<TimerIcon size={28} />}
            title="Nenhuma sessão registrada"
            description="Inicie sua primeira sessão de estudos pelo cronômetro acima."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead className="border-b border-border">
                <tr>
                  <th className="th">Início</th>
                  <th className="th">Fase / Assunto</th>
                  <th className="th">Atividade</th>
                  <th className="th">Duração</th>
                  <th className="th">Status</th>
                  <th className="th text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {list.map((s) => {
                  const state = sessionState(s);
                  return (
                    <tr key={s.id} className="hover:bg-elevated/50">
                      <td className="td whitespace-nowrap">{formatDateTime(s.started_at)}</td>
                      <td className="td">
                        {s.phase_name ? (
                          <span className="block truncate text-xs">{s.phase_name}</span>
                        ) : (
                          <span className="text-xs text-muted">Sem fase</span>
                        )}
                        {s.topic_name && <span className="block truncate text-[11px] text-muted">{s.topic_name}</span>}
                      </td>
                      <td className="td max-w-[220px] truncate text-xs text-muted">{s.description || '—'}</td>
                      <td className="td whitespace-nowrap font-mono text-xs">{formatDuration(elapsedOf(s, now))}</td>
                      <td className="td">
                        {state === 'running' && <Badge tone="success">Rodando</Badge>}
                        {state === 'paused' && <Badge tone="warning">Pausada</Badge>}
                        {state === 'finished' && <Badge>Finalizada</Badge>}
                      </td>
                      <td className="td">
                        <div className="flex justify-end gap-1">
                          {state === 'running' && (
                            <>
                              <Button size="sm" variant="ghost" onClick={() => pause(s)} title="Pausar">
                                <Pause size={13} />
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => stop(s)} title="Finalizar">
                                <Square size={13} />
                              </Button>
                            </>
                          )}
                          {state === 'paused' && (
                            <>
                              <Button size="sm" variant="ghost" onClick={() => resume(s)} title="Retomar">
                                <Play size={13} />
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => stop(s)} title="Finalizar">
                                <Square size={13} />
                              </Button>
                            </>
                          )}
                          {state === 'finished' && (
                            <span className="text-[11px] text-muted">
                              {s.ended_at ? `Encerrada em ${formatDateTime(s.ended_at)}` : 'Encerrada'}
                            </span>
                          )}
                          <Button size="sm" variant="ghost" onClick={() => remove(s)} title="Excluir">
                            <Trash2 size={13} className="text-danger" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <JournalPrompt
        session={journalPrompt}
        onClose={() => setJournalPrompt(null)}
        onSaved={() => {
          setJournalPrompt(null);
          reload();
        }}
      />

      <ConfirmDialog
        open={confirm.open}
        title={confirm.title}
        message={confirm.message}
        danger
        confirmLabel="Excluir"
        onCancel={() => setConfirm({ open: false, title: '', message: '', onConfirm: () => {} })}
        onConfirm={() => {
          setConfirm({ open: false, title: '', message: '', onConfirm: () => {} });
          confirm.onConfirm();
        }}
      />
    </div>
  );
}

// ---------- Convite para criar diário ----------
function JournalPrompt({
  session,
  onClose,
  onSaved,
}: {
  session: StudySession | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');

  useEffect(() => {
    if (session) {
      setTitle(`Sessão de estudo - ${new Date().toLocaleDateString('pt-BR')}`);
      const activity = session.description || session.topic_name || session.phase_name || '—';
      setContent(
        `## O QUE ESTUDEI:\n${activity}\n\n## O QUE APRENDI:\n\n\n## TEMPO:\n${formatDuration(session.duration_seconds)}\n`
      );
    }
  }, [session]);

  const save = async () => {
    if (!session) return;
    setBusy(true);
    try {
      await api.post('/journal', {
        title: title || 'Sessão de estudo',
        content,
        markdown: content,
        phase_id: session.phase_id ?? undefined,
        topic_id: session.topic_id ?? undefined,
        session_id: session.id,
        technologies: [],
        created_at: new Date().toISOString(),
      });
      notify('Registro criado no diário');
      onSaved();
    } catch (err: any) {
      notify(err.message || 'Erro ao criar registro', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!session}
      title="Criar registro no diário?"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Agora não</Button>
          <Button variant="primary" onClick={save} loading={busy}>
            <BookOpen size={14} />
            Criar registro
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted">
          Os dados da sessão foram pré-preenchidos. Você pode ajustar antes de salvar.
        </p>
        <Field label="Título">
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Conteúdo">
          <textarea className="input h-48 resize-y font-mono text-xs" value={content} onChange={(e) => setContent(e.target.value)} />
        </Field>
        <p className="flex items-center gap-1.5 text-[11px] text-muted">
          <Check size={12} /> A sessão será vinculada a este registro.
        </p>
      </div>
    </Modal>
  );
}

import { useMemo, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  ChevronDown,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  Circle,
  CircleDot,
  CircleCheck,
  Eye,
} from 'lucide-react';
import { api } from '@/services/api';
import { useAsync } from '@/hooks/useAsync';
import type { StudyPhase, StudyTopic, TopicStatus } from '@/lib/types';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Field, Loading, Modal, ProgressBar } from '@/components/ui';
import { PRIORITY_LABEL, TOPIC_STATUS_LABEL } from '@/lib/format';
import { useToast } from '@/contexts/ToastContext';

const STATUS_OPTIONS: TopicStatus[] = ['nao_iniciado', 'em_andamento', 'em_revisao', 'concluido'];

const STATUS_ICON: Record<TopicStatus, React.ReactNode> = {
  nao_iniciado: <Circle size={14} className="text-muted" />,
  em_andamento: <CircleDot size={14} className="text-brand" />,
  em_revisao: <Eye size={14} className="text-warning" />,
  concluido: <CircleCheck size={14} className="text-success" />,
};

export default function Roadmap() {
  const { data: phases, loading, error, reload } = useAsync<StudyPhase[]>(() => api.get<StudyPhase[]>('/phases'), []);
  const { notify } = useToast();

  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [phaseModal, setPhaseModal] = useState<{ open: boolean; phase?: StudyPhase }>({ open: false });
  const [topicModal, setTopicModal] = useState<{ open: boolean; phaseId?: number; topic?: StudyTopic }>({ open: false });
  const [confirm, setConfirm] = useState<{ open: boolean; title: string; message: string; onConfirm: () => void }>({
    open: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });
  const totalTopics = useMemo(() => (phases || []).reduce((s, p) => s + p.topics.length, 0), [phases]);  const completed = useMemo(() => (phases || []).reduce((s, p) => s + p.completedTopics, 0), [phases]);

  const toggle = (id: number) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const changeStatus = async (topic: StudyTopic, status: TopicStatus) => {
    try {
      await api.patch(`/phases/topics/${topic.id}/status`, { status });
      notify(`"${topic.name}" → ${TOPIC_STATUS_LABEL[status]}`);
      reload();
    } catch (err: any) {
      notify(err.message || 'Erro ao atualizar status', 'error');
    }
  };

  const reorder = async (topic: StudyTopic, direction: 'up' | 'down') => {
    try {
      await api.post(`/phases/topics/${topic.id}/reorder`, { direction });
      reload();
    } catch (err: any) {
      notify(err.message || 'Erro ao reordenar', 'error');
    }
  };

  const removePhase = (phase: StudyPhase) => {
    setConfirm({
      open: true,
      title: 'Excluir fase',
      message: `Excluir "${phase.name}"? Todos os ${phase.topics.length} assuntos e o progresso vinculado serão removidos. Esta ação não pode ser desfeita.`,
      onConfirm: async () => {
        try {
          await api.delete(`/phases/${phase.id}`);
          notify('Fase excluída');
          reload();
        } catch (err: any) {
          notify(err.message || 'Erro ao excluir fase', 'error');
        }
      },
    });
  };

  const removeTopic = (topic: StudyTopic) => {
    setConfirm({
      open: true,
      title: 'Excluir assunto',
      message: `Excluir o assunto "${topic.name}"? Esta ação não pode ser desfeita.`,
      onConfirm: async () => {
        try {
          await api.delete(`/phases/topics/${topic.id}`);
          notify('Assunto excluído');
          reload();
        } catch (err: any) {
          notify(err.message || 'Erro ao excluir assunto', 'error');
        }
      },
    });
  };

  if (loading) return <Loading label="Carregando roadmap…" />;
  if (error)
    return (
      <Card>
        <EmptyState title="Erro ao carregar roadmap" description={error} action={<Button variant="primary" onClick={reload}>Tentar novamente</Button>} />
      </Card>
    );

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Roadmap Full Stack</h1>
          <p className="mt-1 text-sm text-muted">
            {phases!.length} fases · {completed}/{totalTopics} assuntos concluídos
          </p>
        </div>
        <Button variant="primary" onClick={() => setPhaseModal({ open: true })}>
          <Plus size={15} />
          Nova fase
        </Button>
      </header>

      {phases!.length === 0 ? (
        <Card>
          <EmptyState
            title="Nenhuma fase cadastrada"
            description="Crie a primeira fase para começar a organizar sua trilha de estudos."
            action={
              <Button variant="primary" onClick={() => setPhaseModal({ open: true })}>
                <Plus size={15} />
                Criar fase
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {phases!.map((phase) => {
            const isOpen = expanded.has(phase.id);
            return (
              <Card key={phase.id} padded={false}>
                <div className="flex flex-wrap items-center gap-3 px-5 py-4">
                  <button
                    onClick={() => toggle(phase.id)}
                    className="text-muted transition-colors hover:text-text"
                    aria-label={isOpen ? 'Recolher' : 'Expandir'}
                  >
                    {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-sm font-semibold">{phase.name}</h3>
                      <Badge tone={phase.priority <= 2 ? 'danger' : phase.priority === 3 ? 'warning' : 'neutral'}>
                        Prioridade {PRIORITY_LABEL[phase.priority] ?? phase.priority}
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted">{phase.objective || phase.description}</p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="hidden w-32 sm:block">
                      <div className="mb-1 flex justify-between text-[11px] text-muted">
                        <span>
                          {phase.completedTopics}/{phase.totalTopics}
                        </span>
                        <span>{phase.progressPercent}%</span>
                      </div>
                      <ProgressBar value={phase.progressPercent} />
                    </div>
                    <Badge tone={phase.progressPercent === 100 ? 'success' : 'brand'}>
                      {phase.progressPercent}%
                    </Badge>
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setPhaseModal({ open: true, phase })} title="Editar fase">
                        <Pencil size={14} />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => removePhase(phase)} title="Excluir fase">
                        <Trash2 size={14} className="text-danger" />
                      </Button>
                    </div>
                  </div>
                </div>

                {isOpen && (
                  <div className="border-t border-border">
                    {phase.description && (
                      <p className="border-b border-border px-5 py-3 text-xs text-muted">{phase.description}</p>
                    )}
                    {phase.topics.length === 0 ? (
                      <EmptyState title="Nenhum assunto nesta fase" description="Adicione assuntos para acompanhar o progresso." />
                    ) : (
                      <ul className="divide-y divide-border">
                        {phase.topics.map((topic, idx) => (
                          <li key={topic.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5">
                            {STATUS_ICON[topic.status]}
                            <span className={`min-w-0 flex-1 truncate text-sm ${topic.status === 'concluido' ? 'text-muted line-through' : 'text-text'}`}>
                              {topic.name}
                            </span>

                            <select
                              value={topic.status}
                              onChange={(e) => changeStatus(topic, e.target.value as TopicStatus)}
                              className="input w-auto py-1 text-xs"
                              aria-label={`Status de ${topic.name}`}
                            >
                              {STATUS_OPTIONS.map((s) => (
                                <option key={s} value={s}>
                                  {TOPIC_STATUS_LABEL[s]}
                                </option>
                              ))}
                            </select>

                            <div className="flex gap-0.5">
                              <Button size="sm" variant="ghost" onClick={() => reorder(topic, 'up')} disabled={idx === 0} title="Mover para cima">
                                <ArrowUp size={13} />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => reorder(topic, 'down')}
                                disabled={idx === phase.topics.length - 1}
                                title="Mover para baixo"
                              >
                                <ArrowDown size={13} />
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => setTopicModal({ open: true, phaseId: phase.id, topic })} title="Editar assunto">
                                <Pencil size={13} />
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => removeTopic(topic)} title="Excluir assunto">
                                <Trash2 size={13} className="text-danger" />
                              </Button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="border-t border-border px-5 py-3">
                      <Button size="sm" onClick={() => setTopicModal({ open: true, phaseId: phase.id })}>
                        <Plus size={14} />
                        Adicionar assunto
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <PhaseModal
        state={phaseModal}
        onClose={() => setPhaseModal({ open: false })}
        onSaved={() => {
          setPhaseModal({ open: false });
          reload();
        }}
      />
      <TopicModal
        state={topicModal}
        onClose={() => setTopicModal({ open: false })}
        onSaved={() => {
          setTopicModal({ open: false });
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

// ---------- Modal de fase ----------
function PhaseModal({
  state,
  onClose,
  onSaved,
}: {
  state: { open: boolean; phase?: StudyPhase };
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: state.phase?.name ?? '',
    description: state.phase?.description ?? '',
    objective: state.phase?.objective ?? '',
    priority: state.phase?.priority ?? 3,
  });

  const submit = async () => {
    if (!form.name.trim()) {
      notify('Informe o nome da fase', 'error');
      return;
    }
    setBusy(true);
    try {
      if (state.phase) {
        await api.put(`/phases/${state.phase.id}`, form);
        notify('Fase atualizada');
      } else {
        await api.post('/phases', form);
        notify('Fase criada');
      }
      onSaved();
    } catch (err: any) {
      notify(err.message || 'Erro ao salvar fase', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={state.open}
      title={state.phase ? 'Editar fase' : 'Nova fase'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={submit} loading={busy}>
            Salvar
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Nome">
          <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="FASE 9 — TEMA" />
        </Field>
        <Field label="Descrição">
          <textarea className="input h-20 resize-none" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </Field>
        <Field label="Objetivo">
          <textarea className="input h-20 resize-none" value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value })} />
        </Field>
        <Field label="Prioridade">
          <select className="input" value={form.priority} onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5].map((p) => (
              <option key={p} value={p}>
                {p} — {PRIORITY_LABEL[p]}
              </option>
            ))}
          </select>
        </Field>
      </div>
    </Modal>
  );
}

// ---------- Modal de assunto ----------
function TopicModal({
  state,
  onClose,
  onSaved,
}: {
  state: { open: boolean; phaseId?: number; topic?: StudyTopic };
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: state.topic?.name ?? '',
    status: state.topic?.status ?? ('nao_iniciado' as TopicStatus),
    description: state.topic?.description ?? '',
  });

  const submit = async () => {
    if (!form.name.trim()) {
      notify('Informe o nome do assunto', 'error');
      return;
    }
    setBusy(true);
    try {
      if (state.topic) {
        await api.put(`/phases/topics/${state.topic.id}`, form);
        notify('Assunto atualizado');
      } else if (state.phaseId) {
        await api.post(`/phases/${state.phaseId}/topics`, form);
        notify('Assunto adicionado');
      }
      onSaved();
    } catch (err: any) {
      notify(err.message || 'Erro ao salvar assunto', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={state.open}
      title={state.topic ? 'Editar assunto' : 'Novo assunto'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={submit} loading={busy}>
            Salvar
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Nome">
          <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: Hooks" />
        </Field>
        <Field label="Status">
          <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as TopicStatus })}>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {TOPIC_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Observações">
          <textarea className="input h-24 resize-none" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

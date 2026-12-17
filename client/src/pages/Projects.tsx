import { useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Github, ExternalLink, CheckSquare, Square, FolderKanban } from 'lucide-react';
import { api } from '@/services/api';
import { useAsync } from '@/hooks/useAsync';
import type { Project, ProjectStatus, StudyPhase } from '@/lib/types';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Field, Loading, Modal } from '@/components/ui';
import { PROJECT_STATUS_LABEL, formatDate } from '@/lib/format';
import { useToast } from '@/contexts/ToastContext';

const STATUS_TONE: Record<ProjectStatus, 'neutral' | 'brand' | 'warning' | 'success'> = {
  planejado: 'neutral',
  em_andamento: 'brand',
  pausado: 'warning',
  concluido: 'success',
};

export default function Projects() {
  const { data: projects, loading, error, reload } = useAsync<Project[]>(() => api.get<Project[]>('/projects'), []);
  const { data: phases } = useAsync<StudyPhase[]>(() => api.get<StudyPhase[]>('/phases'), []);
  const { notify } = useToast();

  const [filter, setFilter] = useState('');
  const [modal, setModal] = useState<{ open: boolean; project?: Project }>({ open: false });
  const [taskModal, setTaskModal] = useState<{ open: boolean; projectId?: number }>({ open: false });
  const [confirm, setConfirm] = useState<{ open: boolean; title: string; message: string; onConfirm: () => void }>({
    open: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const filtered = useMemo(
    () => (projects || []).filter((p) => !filter || p.status === filter),
    [projects, filter]
  );

  const toggleTask = async (taskId: number, completed: number) => {
    try {
      await api.put(`/projects/project_tasks/${taskId}`, { completed: completed ? 0 : 1 });
      reload();
    } catch (err: any) {
      notify(err.message || 'Erro ao atualizar tarefa', 'error');
    }
  };

  const addTask = async (title: string) => {
    try {
      await api.post(`/projects/${taskModal.projectId}/tasks`, { title });
      notify('Tarefa adicionada');
      setTaskModal({ open: false });
      reload();
    } catch (err: any) {
      notify(err.message || 'Erro ao adicionar tarefa', 'error');
    }
  };

  const removeTask = async (taskId: number) => {
    try {
      await api.delete(`/projects/project_tasks/${taskId}`);
      reload();
    } catch (err: any) {
      notify(err.message || 'Erro ao remover tarefa', 'error');
    }
  };

  const removeProject = (project: Project) => {
    setConfirm({
      open: true,
      title: 'Excluir projeto',
      message: `Excluir "${project.name}"? Todas as tarefas vinculadas também serão removidas.`,
      onConfirm: async () => {
        try {
          await api.delete(`/projects/${project.id}`);
          notify('Projeto excluído');
          reload();
        } catch (err: any) {
          notify(err.message || 'Erro ao excluir projeto', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Projetos Práticos</h1>
          <p className="mt-1 text-sm text-muted">Acompanhe seus projetos, tarefas e links</p>
        </div>
        <Button variant="primary" onClick={() => setModal({ open: true })}>
          <Plus size={15} />
          Novo projeto
        </Button>
      </header>

      <div className="flex flex-wrap gap-2">
        {['', 'planejado', 'em_andamento', 'pausado', 'concluido'].map((s) => (
          <button
            key={s || 'all'}
            onClick={() => setFilter(s)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              filter === s ? 'bg-brand/10 text-brand' : 'bg-elevated text-muted hover:text-text'
            }`}
          >
            {s === '' ? 'Todos' : PROJECT_STATUS_LABEL[s]}
          </button>
        ))}
      </div>

      {loading ? (
        <Loading label="Carregando projetos…" />
      ) : error ? (
        <Card>
          <EmptyState title="Erro ao carregar projetos" description={error} action={<Button variant="primary" onClick={reload}>Tentar novamente</Button>} />
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FolderKanban size={28} />}
            title="Nenhum projeto encontrado"
            description="Crie um projeto prático para acompanhar sua evolução."
            action={
              <Button variant="primary" onClick={() => setModal({ open: true })}>
                <Plus size={15} />
                Novo projeto
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filtered.map((project) => {
            const tasks = project.tasks || [];
            const done = tasks.filter((t) => t.completed === 1).length;
            const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
            return (
              <Card key={project.id}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold">{project.name}</h3>
                    <p className="mt-1 line-clamp-2 text-xs text-muted">{project.description || project.objective}</p>
                  </div>
                  <Badge tone={STATUS_TONE[project.status]}>{PROJECT_STATUS_LABEL[project.status]}</Badge>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {project.phase_name && <Badge tone="info">{project.phase_name}</Badge>}
                  {(project.technologies || []).map((t) => (
                    <Badge key={t}>{t}</Badge>
                  ))}
                </div>

                {project.start_date && (
                  <p className="mt-3 text-[11px] text-muted">
                    Início: {formatDate(project.start_date)}
                    {project.end_date ? ` · Conclusão: ${formatDate(project.end_date)}` : ''}
                  </p>
                )}

                {(project.github_link || project.publish_link) && (
                  <div className="mt-3 flex flex-wrap gap-3">
                    {project.github_link && (
                      <a
                        href={project.github_link}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1.5 text-xs text-brand hover:underline"
                      >
                        <Github size={13} /> GitHub
                      </a>
                    )}
                    {project.publish_link && (
                      <a
                        href={project.publish_link}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1.5 text-xs text-brand hover:underline"
                      >
                        <ExternalLink size={13} /> Publicação
                      </a>
                    )}
                  </div>
                )}

                <div className="mt-4 border-t border-border pt-3">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-medium">Tarefas ({done}/{tasks.length})</p>
                    <Button size="sm" variant="ghost" onClick={() => setTaskModal({ open: true, projectId: project.id })}>
                      <Plus size={13} />
                      Tarefa
                    </Button>
                  </div>

                  {tasks.length === 0 ? (
                    <p className="text-[11px] text-muted">Nenhuma tarefa cadastrada.</p>
                  ) : (
                    <>
                      <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-elevated">
                        <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${pct}%` }} />
                      </div>
                      <ul className="space-y-1">
                        {tasks.map((task) => (
                          <li key={task.id} className="group flex items-center gap-2">
                            <button onClick={() => toggleTask(task.id, task.completed)} className="text-muted hover:text-text">
                              {task.completed ? <CheckSquare size={14} className="text-success" /> : <Square size={14} />}
                            </button>
                            <span className={`flex-1 truncate text-xs ${task.completed ? 'text-muted line-through' : 'text-text'}`}>
                              {task.title}
                            </span>
                            <button
                              onClick={() => removeTask(task.id)}
                              className="opacity-0 transition-opacity group-hover:opacity-100"
                              title="Remover tarefa"
                            >
                              <Trash2 size={12} className="text-danger" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>

                <div className="mt-4 flex justify-end gap-1 border-t border-border pt-3">
                  <Button size="sm" variant="ghost" onClick={() => setModal({ open: true, project })}>
                    <Pencil size={13} />
                    Editar
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => removeProject(project)}>
                    <Trash2 size={13} className="text-danger" />
                    Excluir
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ProjectModal
        state={modal}
        phases={phases || []}
        onClose={() => setModal({ open: false })}
        onSaved={() => {
          setModal({ open: false });
          reload();
        }}
      />

      <TaskModal
        state={taskModal}
        onClose={() => setTaskModal({ open: false })}
        onSubmit={addTask}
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

// ---------- Modal projeto ----------
function ProjectModal({
  state,
  phases,
  onClose,
  onSaved,
}: {
  state: { open: boolean; project?: Project };
  phases: StudyPhase[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: '',
    description: '',
    objective: '',
    technologies: '',
    status: 'planejado' as ProjectStatus,
    start_date: '',
    end_date: '',
    github_link: '',
    publish_link: '',
    phase_id: '',
    notes: '',
  });

  useEffect(() => {
    if (state.open) {
      const p = state.project;
      setForm({
        name: p?.name ?? '',
        description: p?.description ?? '',
        objective: p?.objective ?? '',
        technologies: (p?.technologies || []).join(', '),
        status: p?.status ?? 'planejado',
        start_date: p?.start_date ?? '',
        end_date: p?.end_date ?? '',
        github_link: p?.github_link ?? '',
        publish_link: p?.publish_link ?? '',
        phase_id: p?.phase_id ? String(p.phase_id) : '',
        notes: p?.notes ?? '',
      });
    }
  }, [state.open, state.project]);

  const submit = async () => {
    if (!form.name.trim()) {
      notify('Informe o nome do projeto', 'error');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        name: form.name,
        description: form.description,
        objective: form.objective,
        technologies: form.technologies.split(',').map((t) => t.trim()).filter(Boolean),
        status: form.status,
        start_date: form.start_date || null,
        end_date: form.end_date || null,
        github_link: form.github_link,
        publish_link: form.publish_link,
        phase_id: form.phase_id ? Number(form.phase_id) : undefined,
        notes: form.notes,
      };
      if (state.project) {
        await api.put(`/projects/${state.project.id}`, payload);
        notify('Projeto atualizado');
      } else {
        await api.post('/projects', payload);
        notify('Projeto criado');
      }
      onSaved();
    } catch (err: any) {
      notify(err.message || 'Erro ao salvar projeto', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={state.open}
      wide
      title={state.project ? 'Editar projeto' : 'Novo projeto'}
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
          <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <Field label="Descrição">
          <textarea className="input h-20 resize-none" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </Field>
        <Field label="Objetivo">
          <textarea className="input h-20 resize-none" value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tecnologias" hint="Separe por vírgula">
            <input className="input" value={form.technologies} onChange={(e) => setForm({ ...form, technologies: e.target.value })} />
          </Field>
          <Field label="Status">
            <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ProjectStatus })}>
              {(Object.keys(PROJECT_STATUS_LABEL) as ProjectStatus[]).map((s) => (
                <option key={s} value={s}>
                  {PROJECT_STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Data de início">
            <input type="date" className="input" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
          </Field>
          <Field label="Data de conclusão">
            <input type="date" className="input" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
          </Field>
          <Field label="Link do GitHub">
            <input className="input" value={form.github_link} onChange={(e) => setForm({ ...form, github_link: e.target.value })} placeholder="https://github.com/..." />
          </Field>
          <Field label="Link da publicação">
            <input className="input" value={form.publish_link} onChange={(e) => setForm({ ...form, publish_link: e.target.value })} placeholder="https://..." />
          </Field>
        </div>
        <Field label="Fase relacionada">
          <select className="input" value={form.phase_id} onChange={(e) => setForm({ ...form, phase_id: e.target.value })}>
            <option value="">Sem fase</option>
            {phases.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Anotações">
          <textarea className="input h-24 resize-none" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

// ---------- Modal tarefa ----------
function TaskModal({
  state,
  onClose,
  onSubmit,
}: {
  state: { open: boolean; projectId?: number };
  onClose: () => void;
  onSubmit: (title: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!title.trim()) return;
    setBusy(true);
    await onSubmit(title.trim());
    setTitle('');
    setBusy(false);
  };

  return (
    <Modal
      open={state.open}
      title="Nova tarefa"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={submit} loading={busy}>
            Adicionar
          </Button>
        </>
      }
    >
      <Field label="Descrição da tarefa">
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus placeholder="Ex.: Implementar formulário de login" />
      </Field>
    </Modal>
  );
}

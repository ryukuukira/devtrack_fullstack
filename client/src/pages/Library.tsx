import { useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Search, ExternalLink, Library as LibraryIcon, FileText } from 'lucide-react';
import { api } from '@/services/api';
import { useAsync } from '@/hooks/useAsync';
import type { Resource, StudyPhase } from '@/lib/types';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Field, Loading, Modal } from '@/components/ui';
import { RESOURCE_CATEGORIES } from '@/lib/format';
import { useToast } from '@/contexts/ToastContext';

export default function Library() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const { notify } = useToast();

  const query = useMemo(() => {
    const p = new URLSearchParams();
    if (search) p.set('search', search);
    if (category) p.set('category', category);
    const s = p.toString();
    return s ? `/resources?${s}` : '/resources';
  }, [search, category]);

  const { data: resources, loading, error, reload } = useAsync<Resource[]>(() => api.get<Resource[]>(query), [query]);
  const { data: phases } = useAsync<StudyPhase[]>(() => api.get<StudyPhase[]>('/phases'), []);

  const [modal, setModal] = useState<{ open: boolean; resource?: Resource }>({ open: false });
  const [confirm, setConfirm] = useState<{ open: boolean; title: string; message: string; onConfirm: () => void }>({
    open: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const topics = useMemo(() => (phases || []).flatMap((p) => p.topics.map((t) => ({ ...t, phaseName: p.name }))), [phases]);

  const remove = (resource: Resource) => {
    setConfirm({
      open: true,
      title: 'Excluir material',
      message: `Excluir "${resource.title}"? Esta ação não pode ser desfeita.`,
      onConfirm: async () => {
        try {
          await api.delete(`/resources/${resource.id}`);
          notify('Material excluído');
          reload();
        } catch (err: any) {
          notify(err.message || 'Erro ao excluir material', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Biblioteca de Conhecimento</h1>
          <p className="mt-1 text-sm text-muted">Referências, cursos, artigos e materiais de referência</p>
        </div>
        <Button variant="primary" onClick={() => setModal({ open: true })}>
          <Plus size={15} />
          Novo material
        </Button>
      </header>

      <Card>
        <div className="grid gap-3 md:grid-cols-3">
          <div className="relative md:col-span-2">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input className="input pl-9" placeholder="Pesquisar materiais..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Todas as categorias</option>
            {RESOURCE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {loading ? (
        <Loading label="Carregando materiais…" />
      ) : error ? (
        <Card>
          <EmptyState title="Erro ao carregar materiais" description={error} action={<Button variant="primary" onClick={reload}>Tentar novamente</Button>} />
        </Card>
      ) : (resources || []).length === 0 ? (
        <Card>
          <EmptyState
            icon={<LibraryIcon size={28} />}
            title="Nenhum material encontrado"
            description="Cadastre documentações, cursos e artigos para consulta rápida."
            action={
              <Button variant="primary" onClick={() => setModal({ open: true })}>
                <Plus size={15} />
                Novo material
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {(resources || []).map((r) => (
            <Card key={r.id}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-2.5">
                  <FileText size={16} className="mt-0.5 shrink-0 text-muted" />
                  <h3 className="truncate text-sm font-semibold">{r.title}</h3>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setModal({ open: true, resource: r })} title="Editar">
                    <Pencil size={13} />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => remove(r)} title="Excluir">
                    <Trash2 size={13} className="text-danger" />
                  </Button>
                </div>
              </div>

              {r.description && <p className="mt-2 line-clamp-2 text-xs text-muted">{r.description}</p>}

              <div className="mt-3 flex flex-wrap gap-1.5">
                {r.category && <Badge tone="brand">{r.category}</Badge>}
                {r.technology && <Badge>{r.technology}</Badge>}
                {r.phase_name && <Badge tone="info">{r.phase_name}</Badge>}
              </div>

              {r.url && (
                <a
                  href={r.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 flex items-center gap-1.5 truncate text-xs text-brand hover:underline"
                >
                  <ExternalLink size={12} />
                  <span className="truncate">{r.url}</span>
                </a>
              )}

              {r.notes && <p className="mt-2 line-clamp-2 text-[11px] text-muted">{r.notes}</p>}
            </Card>
          ))}
        </div>
      )}

      <ResourceModal
        state={modal}
        phases={phases || []}
        topics={topics}
        onClose={() => setModal({ open: false })}
        onSaved={() => {
          setModal({ open: false });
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

// ---------- Modal ----------
function ResourceModal({
  state,
  phases,
  topics,
  onClose,
  onSaved,
}: {
  state: { open: boolean; resource?: Resource };
  phases: StudyPhase[];
  topics: Array<{ id: number; name: string; phaseName: string }>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: '',
    technology: '',
    url: '',
    file_path: '',
    phase_id: '',
    topic_id: '',
    notes: '',
  });

  useEffect(() => {
    if (state.open) {
      const r = state.resource;
      setForm({
        title: r?.title ?? '',
        description: r?.description ?? '',
        category: r?.category ?? '',
        technology: r?.technology ?? '',
        url: r?.url ?? '',
        file_path: r?.file_path ?? '',
        phase_id: r?.phase_id ? String(r.phase_id) : '',
        topic_id: r?.topic_id ? String(r.topic_id) : '',
        notes: r?.notes ?? '',
      });
    }
  }, [state.open, state.resource]);

  const submit = async () => {
    if (!form.title.trim()) {
      notify('Informe o título do material', 'error');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        title: form.title,
        description: form.description,
        category: form.category,
        technology: form.technology,
        url: form.url,
        file_path: form.file_path,
        phase_id: form.phase_id ? Number(form.phase_id) : undefined,
        topic_id: form.topic_id ? Number(form.topic_id) : undefined,
        notes: form.notes,
      };
      if (state.resource) {
        await api.put(`/resources/${state.resource.id}`, payload);
        notify('Material atualizado');
      } else {
        await api.post('/resources', payload);
        notify('Material criado');
      }
      onSaved();
    } catch (err: any) {
      notify(err.message || 'Erro ao salvar material', 'error');
    } finally {
      setBusy(false);
    }
  };

  const phaseTopics = useMemo(() => {
    if (!form.phase_id) return topics;
    const phase = phases.find((p) => String(p.id) === form.phase_id);
    return topics.filter((t) => phase?.topics.some((pt) => pt.id === t.id));
  }, [form.phase_id, phases, topics]);

  return (
    <Modal
      open={state.open}
      wide
      title={state.resource ? 'Editar material' : 'Novo material'}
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
        <Field label="Título">
          <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </Field>
        <Field label="Descrição">
          <textarea className="input h-20 resize-none" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Categoria">
            <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              <option value="">Sem categoria</option>
              {RESOURCE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tecnologia">
            <input className="input" value={form.technology} onChange={(e) => setForm({ ...form, technology: e.target.value })} placeholder="Ex.: React" />
          </Field>
          <Field label="URL">
            <input className="input" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://..." />
          </Field>
          <Field label="Arquivo associado">
            <input className="input" value={form.file_path} onChange={(e) => setForm({ ...form, file_path: e.target.value })} placeholder="Caminho dentro de data/files" />
          </Field>
          <Field label="Fase">
            <select className="input" value={form.phase_id} onChange={(e) => setForm({ ...form, phase_id: e.target.value, topic_id: '' })}>
              <option value="">Sem fase</option>
              {phases.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Assunto">
            <select className="input" value={form.topic_id} onChange={(e) => setForm({ ...form, topic_id: e.target.value })}>
              <option value="">Sem assunto</option>
              {phaseTopics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Observações">
          <textarea className="input h-24 resize-none" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

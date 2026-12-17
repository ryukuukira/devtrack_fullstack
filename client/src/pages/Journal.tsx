import { useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Search, FileText, List, Eye } from 'lucide-react';
import { api } from '@/services/api';
import { useAsync } from '@/hooks/useAsync';
import type { JournalEntry, StudyPhase } from '@/lib/types';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Field, Loading, Modal } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { useToast } from '@/contexts/ToastContext';

const QUICK_TEMPLATE = `## O QUE ESTUDEI:


## O QUE APRENDI:


## O QUE NÃO ENTENDI:


## DIFICULDADES:


## COMO RESOLVI:


## PRÓXIMO PASSO:

`;

const MARKERS: Array<{ key: string; label: string }> = [
  { key: 'O QUE ESTUDEI', label: 'O que estudei' },
  { key: 'O QUE APRENDI', label: 'O que aprendi' },
  { key: 'O QUE NÃO ENTENDI', label: 'O que não entendi' },
  { key: 'DIFICULDADES', label: 'Dificuldades' },
  { key: 'COMO RESOLVI', label: 'Como resolvi' },
  { key: 'PRÓXIMO PASSO', label: 'Próximo passo' },
];

export default function Journal() {
  const [search, setSearch] = useState('');
  const [phaseFilter, setPhaseFilter] = useState('');
  const [techFilter, setTechFilter] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [modal, setModal] = useState<{ open: boolean; entry?: JournalEntry }>({ open: false });
  const [confirm, setConfirm] = useState<{ open: boolean; title: string; message: string; onConfirm: () => void }>({
    open: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });
  const [previewId, setPreviewId] = useState<number | null>(null);

  const query = useMemo(() => {
    const p = new URLSearchParams();
    if (search) p.set('search', search);
    if (phaseFilter) p.set('phase_id', phaseFilter);
    if (techFilter) p.set('technology', techFilter);
    if (from) p.set('from', from);
    if (to) p.set('to', `${to}T23:59:59`);
    const s = p.toString();
    return s ? `/journal?${s}` : '/journal';
  }, [search, phaseFilter, techFilter, from, to]);

  const { data: entries, loading, error, reload } = useAsync<JournalEntry[]>(() => api.get<JournalEntry[]>(query), [query]);
  const { data: phases } = useAsync<StudyPhase[]>(() => api.get<StudyPhase[]>('/phases'), []);
  const { notify } = useToast();

  const allTechs = useMemo(() => {
    const set = new Set<string>();
    (entries || []).forEach((e) => {
      try {
        JSON.parse(e.technologies || '[]').forEach((t: string) => set.add(t));
      } catch {
        /* ignore */
      }
    });
    return Array.from(set).sort();
  }, [entries]);

  const remove = (entry: JournalEntry) => {
    setConfirm({
      open: true,
      title: 'Excluir registro',
      message: `Excluir o registro "${entry.title}"? Esta ação não pode ser desfeita.`,
      onConfirm: async () => {
        try {
          await api.delete(`/journal/${entry.id}`);
          reload();
        } catch (err: any) {
          notify(err.message || 'Erro ao excluir registro', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Diário de Estudos</h1>
          <p className="mt-1 text-sm text-muted">Registre o que você estudou, aprendeu e onde travou</p>
        </div>
        <Button variant="primary" onClick={() => setModal({ open: true })}>
          <Plus size={15} />
          Novo registro
        </Button>
      </header>

      <Card>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              className="input pl-9"
              placeholder="Pesquisar registros..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="input" value={phaseFilter} onChange={(e) => setPhaseFilter(e.target.value)}>
            <option value="">Todas as fases</option>
            {(phases || []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select className="input" value={techFilter} onChange={(e) => setTechFilter(e.target.value)}>
            <option value="">Todas as tecnologias</option>
            {allTechs.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Data inicial" />
            <input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Data final" />
          </div>
        </div>
      </Card>

      {loading ? (
        <Loading label="Carregando registros…" />
      ) : error ? (
        <Card>
          <EmptyState title="Erro ao carregar registros" description={error} action={<Button variant="primary" onClick={reload}>Tentar novamente</Button>} />
        </Card>
      ) : (entries || []).length === 0 ? (
        <Card>
          <EmptyState
            icon={<FileText size={28} />}
            title="Nenhum registro encontrado"
            description="Crie seu primeiro registro de diário ou ajuste os filtros."
            action={
              <Button variant="primary" onClick={() => setModal({ open: true })}>
                <Plus size={15} />
                Novo registro
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {(entries || []).map((entry) => {
            const techs: string[] = (() => {
              try {
                return JSON.parse(entry.technologies || '[]');
              } catch {
                return [];
              }
            })();
            const isPreview = previewId === entry.id;
            return (
              <Card key={entry.id}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold">{entry.title}</h3>
                    <p className="mt-0.5 text-xs text-muted">{formatDateTime(entry.created_at)}</p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setPreviewId(isPreview ? null : entry.id)} title={isPreview ? 'Ocultar' : 'Visualizar'}>
                      {isPreview ? <List size={14} /> : <Eye size={14} />}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setModal({ open: true, entry })} title="Editar">
                      <Pencil size={14} />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => remove(entry)} title="Excluir">
                      <Trash2 size={14} className="text-danger" />
                    </Button>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {entry.phase_name && <Badge tone="brand">{entry.phase_name}</Badge>}
                  {entry.topic_name && <Badge tone="info">{entry.topic_name}</Badge>}
                  {techs.map((t) => (
                    <Badge key={t}>{t}</Badge>
                  ))}
                </div>

                {isPreview ? (
                  <pre className="mt-3 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg bg-elevated p-3 font-mono text-xs leading-relaxed text-text">
                    {entry.markdown || entry.content}
                  </pre>
                ) : (
                  <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-xs leading-relaxed text-muted">
                    {entry.markdown || entry.content}
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <JournalModal
        state={modal}
        phases={phases || []}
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
function JournalModal({
  state,
  phases,
  onClose,
  onSaved,
}: {
  state: { open: boolean; entry?: JournalEntry };
  phases: StudyPhase[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    title: state.entry?.title ?? '',
    markdown: state.entry?.markdown || state.entry?.content || '',
    phase_id: state.entry?.phase_id ?? '',
    topic_id: state.entry?.topic_id ?? '',
    technologies: (() => {
      try {
        return (JSON.parse(state.entry?.technologies || '[]') as string[]).join(', ');
      } catch {
        return '';
      }
    })(),
  });
  const [showTemplate, setShowTemplate] = useState(false);

  const topics = useMemo(() => {
    const phase = phases.find((p) => String(p.id) === String(form.phase_id));
    return phase?.topics ?? [];
  }, [phases, form.phase_id]);

  useEffect(() => {
    if (!state.open) {
      setForm({
        title: '',
        markdown: '',
        phase_id: '',
        topic_id: '',
        technologies: '',
      });
      setShowTemplate(false);
    }
  }, [state.open]);

  const submit = async () => {
    if (!form.title.trim()) {
      notify('Informe um título para o registro', 'error');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        title: form.title,
        content: form.markdown,
        markdown: form.markdown,
        phase_id: form.phase_id ? Number(form.phase_id) : undefined,
        topic_id: form.topic_id ? Number(form.topic_id) : undefined,
        technologies: form.technologies
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        created_at: state.entry?.created_at ?? new Date().toISOString(),
      };
      if (state.entry) {
        await api.put(`/journal/${state.entry.id}`, payload);
        notify('Registro atualizado');
      } else {
        await api.post('/journal', payload);
        notify('Registro criado');
      }
      onSaved();
    } catch (err: any) {
      notify(err.message || 'Erro ao salvar registro', 'error');
    } finally {
      setBusy(false);
    }
  };

  const insertMarker = (key: string) => {
    const marker = `## ${key}:`;
    setForm((f) => ({ ...f, markdown: f.markdown ? `${f.markdown}\n${marker}\n` : `${marker}\n` }));
  };

  return (
    <Modal
      open={state.open}
      wide
      title={state.entry ? 'Editar registro' : 'Novo registro'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={submit} loading={busy}>
            Salvar registro
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Título">
          <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Ex.: Hooks com useEffect" />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Fase">
            <select
              className="input"
              value={form.phase_id}
              onChange={(e) => setForm({ ...form, phase_id: e.target.value, topic_id: '' })}
            >
              <option value="">Sem fase</option>
              {phases.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Assunto">
            <select className="input" value={form.topic_id} onChange={(e) => setForm({ ...form, topic_id: e.target.value })} disabled={!form.phase_id}>
              <option value="">Sem assunto</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Tecnologias utilizadas" hint="Separe por vírgula">
          <input className="input" value={form.technologies} onChange={(e) => setForm({ ...form, technologies: e.target.value })} placeholder="React, TypeScript" />
        </Field>

        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label className="label mb-0">Conteúdo (Markdown)</label>
            <div className="flex flex-wrap gap-1">
              <Button size="sm" variant="ghost" onClick={() => setShowTemplate((v) => !v)}>
                <FileText size={12} />
                Modelo rápido
              </Button>
              {MARKERS.map((m) => (
                <Button key={m.key} size="sm" variant="ghost" onClick={() => insertMarker(m.key)}>
                  + {m.label}
                </Button>
              ))}
            </div>
          </div>

          {showTemplate && (
            <div className="mb-2 rounded-lg border border-border bg-elevated p-3">
              <p className="mb-2 text-[11px] text-muted">
                Modelo rápido — clique em “Aplicar modelo” para preencher a estrutura do registro.
              </p>
              <Button
                size="sm"
                onClick={() => {
                  setForm((f) => ({ ...f, markdown: f.markdown ? `${f.markdown}\n\n${QUICK_TEMPLATE}` : QUICK_TEMPLATE }));
                  setShowTemplate(false);
                }}
              >
                Aplicar modelo
              </Button>
            </div>
          )}

          <textarea
            className="input h-64 resize-y font-mono text-xs leading-relaxed"
            value={form.markdown}
            onChange={(e) => setForm({ ...form, markdown: e.target.value })}
            placeholder="Escreva seu registro em Markdown..."
          />
          <p className="mt-1 text-[11px] text-muted">
            {form.markdown.length} caracteres · Markdown suportado (títulos, listas, negrito, código)
          </p>
        </div>
      </div>
    </Modal>
  );
}

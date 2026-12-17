import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FolderOpen,
  FolderPlus,
  Upload,
  Search,
  Home,
  ChevronRight,
  Download,
  Trash2,
  Pencil,
  Eye,
  FolderUp,
  RefreshCw,
  FileCode,
  FileText,
  Image as ImageIcon,
  FileArchive,
  FileType,
} from 'lucide-react';
import { api } from '@/services/api';
import { useAsync } from '@/hooks/useAsync';
import type { FileEntry, FolderEntry, StudyPhase } from '@/lib/types';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Field, Loading, Modal } from '@/components/ui';
import { formatBytes, formatDateTime } from '@/lib/format';
import { useToast } from '@/contexts/ToastContext';
import { FILE_EXTENSIONS } from '@/lib/format';

interface FilesResponse {
  currentPath: string;
  folders: FolderEntry[];
  files: FileEntry[];
}

function iconForFile(ext: string) {
  const e = ext.toLowerCase();
  if (['png', 'jpg', 'svg'].includes(e)) return <ImageIcon size={16} className="text-accent" />;
  if (['pdf', 'docx', 'txt', 'md'].includes(e)) return <FileText size={16} className="text-danger" />;
  if (['html', 'css', 'js', 'ts', 'json'].includes(e)) return <FileCode size={16} className="text-brand" />;
  if (e === 'zip') return <FileArchive size={16} className="text-warning" />;
  return <FileType size={16} className="text-muted" />;
}

export default function Files() {
  const [currentPath, setCurrentPath] = useState('/');
  const [search, setSearch] = useState('');
  const [extFilter, setExtFilter] = useState('');
  const { notify } = useToast();

  const query = useMemo(() => {
    const p = new URLSearchParams();
    p.set('folder', currentPath === '/' ? '' : currentPath);
    if (search) p.set('search', search);
    if (extFilter) p.set('ext', extFilter);
    return `/files?${p.toString()}`;
  }, [currentPath, search, extFilter]);

  const { data, loading, error, reload } = useAsync<FilesResponse>(() => api.get<FilesResponse>(query), [query]);
  const { data: phases } = useAsync<StudyPhase[]>(() => api.get<StudyPhase[]>('/phases'), []);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<{ type: 'file' | 'folder'; item: FileEntry | FolderEntry } | null>(null);
  const [moveTarget, setMoveTarget] = useState<FileEntry | null>(null);
  const [previewTarget, setPreviewTarget] = useState<FileEntry | null>(null);
  const [previewContent, setPreviewContent] = useState('');
  const [confirm, setConfirm] = useState<{ open: boolean; title: string; message: string; onConfirm: () => void }>({
    open: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });
  const [dragActive, setDragActive] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const breadcrumbs = useMemo(() => {
    const parts = currentPath === '/' ? [] : currentPath.split('/').filter(Boolean);
    return parts.map((name, i) => ({
      name,
      path: parts.slice(0, i + 1).join('/'),
    }));
  }, [currentPath]);

  const uploadFiles = async (files: FileList | null) => {
    if (!files || !files.length) return;
    for (const file of Array.from(files)) {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (!FILE_EXTENSIONS.includes(ext)) {
        notify(`Formato não permitido: ${file.name}`, 'error');
        continue;
      }
      if (file.size > 20 * 1024 * 1024) {
        notify(`Arquivo muito grande (máx. 20 MB): ${file.name}`, 'error');
        continue;
      }
      const fd = new FormData();
      fd.append('file', file);
      fd.append('folder', currentPath === '/' ? '/' : currentPath);
      try {
        await api.upload('/files/upload', fd);
        notify(`${file.name} enviado`);
      } catch (err: any) {
        notify(err.message || `Falha ao enviar ${file.name}`, 'error');
      }
    }
    reload();
  };

  const deleteFile = (file: FileEntry) => {
    setConfirm({
      open: true,
      title: 'Excluir arquivo',
      message: `Excluir "${file.name}"? O arquivo será removido do disco permanentemente.`,
      onConfirm: async () => {
        try {
          await api.delete(`/files/${file.id}`);
          notify('Arquivo excluído');
          reload();
        } catch (err: any) {
          notify(err.message || 'Erro ao excluir arquivo', 'error');
        }
      },
    });
  };

  const deleteFolder = (folder: FolderEntry) => {
    setConfirm({
      open: true,
      title: 'Excluir pasta',
      message: `Excluir a pasta "${folder.name}"? Somente pastas vazias podem ser removidas.`,
      onConfirm: async () => {
        try {
          await api.delete(`/files/folders/${folder.id}`);
          notify('Pasta excluída');
          reload();
        } catch (err: any) {
          notify(err.message || 'Erro ao excluir pasta', 'error');
        }
      },
    });
  };

  const openPreview = async (file: FileEntry) => {
    setPreviewTarget(file);
    setPreviewContent('');
    try {
      const res = await fetch(`/api/files/${file.id}/preview`);
      const text = await res.text();
      setPreviewContent(text);
    } catch {
      setPreviewContent('Não foi possível carregar o conteúdo do arquivo.');
    }
  };

  const topics = useMemo(() => {
    const all = (phases || []).flatMap((p) => p.topics.map((t) => ({ ...t, phaseName: p.name })));
    return all;
  }, [phases]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Gerenciador de Arquivos</h1>
          <p className="mt-1 text-sm text-muted">Materiais, códigos e documentos organizados por fase</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setNewFolderOpen(true)}>
            <FolderPlus size={15} />
            Nova pasta
          </Button>
          <Button variant="primary" onClick={() => setUploadOpen(true)}>
            <Upload size={15} />
            Enviar arquivos
          </Button>
        </div>
      </header>

      <Card>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <button
            onClick={() => setCurrentPath('/')}
            className="flex items-center gap-1.5 rounded px-1.5 py-1 text-muted transition-colors hover:text-text"
          >
            <Home size={14} />
            Raiz
          </button>
          {breadcrumbs.map((b) => (
            <span key={b.path} className="flex items-center gap-1.5">
              <ChevronRight size={13} className="text-muted/50" />
              <button
                onClick={() => setCurrentPath(b.path)}
                className="rounded px-1.5 py-1 text-muted transition-colors hover:text-text"
              >
                {b.name}
              </button>
            </span>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input className="input pl-9" placeholder="Pesquisar arquivos..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select className="input w-auto" value={extFilter} onChange={(e) => setExtFilter(e.target.value)}>
            <option value="">Todas as extensões</option>
            {FILE_EXTENSIONS.map((e) => (
              <option key={e} value={e}>
                .{e}
              </option>
            ))}
          </select>
          <Button variant="ghost" onClick={reload} title="Atualizar">
            <RefreshCw size={15} />
          </Button>
        </div>
      </Card>

      {dragActive && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center border-2 border-dashed border-brand bg-bg/80"
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            uploadFiles(e.dataTransfer.files);
          }}
        >
          <p className="text-lg font-medium">Solte os arquivos para enviar</p>
        </div>
      )}

      <Card padded={false}>
        {loading ? (
          <Loading />
        ) : error ? (
          <EmptyState title="Erro ao carregar arquivos" description={error} action={<Button variant="primary" onClick={reload}>Tentar novamente</Button>} />
        ) : (data?.folders.length ?? 0) === 0 && (data?.files.length ?? 0) === 0 ? (
          <EmptyState
            icon={<FolderOpen size={28} />}
            title="Pasta vazia"
            description="Envie arquivos ou crie subpastas para organizar seus materiais."
            action={
              <Button variant="primary" onClick={() => setUploadOpen(true)}>
                <Upload size={15} />
                Enviar arquivos
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px]">
              <thead className="border-b border-border">
                <tr>
                  <th className="th">Nome</th>
                  <th className="th">Tipo</th>
                  <th className="th">Tamanho</th>
                  <th className="th">Incluído em</th>
                  <th className="th text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(data?.folders || []).map((folder) => (
                  <tr key={`f-${folder.id}`} className="hover:bg-elevated/50">
                    <td className="td">
                      <button
                        onClick={() => setCurrentPath(folder.path)}
                        className="flex items-center gap-2.5 font-medium transition-colors hover:text-brand"
                      >
                        <FolderOpen size={16} className="text-brand" />
                        {folder.name}
                      </button>
                    </td>
                    <td className="td">
                      <Badge>Pasta</Badge>
                    </td>
                    <td className="td text-muted">—</td>
                    <td className="td text-xs text-muted">{formatDateTime(folder.created_at)}</td>
                    <td className="td">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => setRenameTarget({ type: 'folder', item: folder })} title="Renomear">
                          <Pencil size={13} />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => deleteFolder(folder)} title="Excluir pasta">
                          <Trash2 size={13} className="text-danger" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}

                {(data?.files || []).map((file) => (
                  <tr key={file.id} className="hover:bg-elevated/50">
                    <td className="td">
                      <div className="flex items-center gap-2.5">
                        {iconForFile(file.extension)}
                        <span className="truncate font-medium">{file.name}</span>
                        {file.topic_id && <Badge tone="info">Vinculado</Badge>}
                      </div>
                    </td>
                    <td className="td text-xs text-muted uppercase">{file.extension || '—'}</td>
                    <td className="td text-xs text-muted">{formatBytes(file.size)}</td>
                    <td className="td text-xs text-muted">{formatDateTime(file.created_at)}</td>
                    <td className="td">
                      <div className="flex justify-end gap-1">
                        {['txt', 'md', 'html', 'css', 'js', 'ts', 'json'].includes(file.extension) && (
                          <Button size="sm" variant="ghost" onClick={() => openPreview(file)} title="Visualizar">
                            <Eye size={13} />
                          </Button>
                        )}
                        <a href={api.downloadUrl(`/files/${file.id}/download`)} download title="Baixar">
                          <Button size="sm" variant="ghost">
                            <Download size={13} />
                          </Button>
                        </a>
                        <Button size="sm" variant="ghost" onClick={() => setMoveTarget(file)} title="Mover">
                          <FolderUp size={13} />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setRenameTarget({ type: 'file', item: file })} title="Renomear">
                          <Pencil size={13} />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => deleteFile(file)} title="Excluir">
                          <Trash2 size={13} className="text-danger" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="text-center text-[11px] text-muted">
        Todos os arquivos ficam em <code className="font-mono">data/files</code> — acesso restrito a essa pasta.
      </p>

      {/* Upload */}
      <Modal
        open={uploadOpen}
        title="Enviar arquivos"
        onClose={() => setUploadOpen(false)}
        footer={
          <>
            <Button onClick={() => setUploadOpen(false)}>Fechar</Button>
            <Button variant="primary" onClick={() => fileInput.current?.click()}>
              <Upload size={14} />
              Selecionar arquivos
            </Button>
          </>
        }
      >
        <div
          className="flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-border py-10"
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            uploadFiles(e.dataTransfer.files);
          }}
        >
          <Upload size={24} className="text-muted" />
          <p className="text-sm text-muted">Arraste os arquivos aqui ou clique em “Selecionar arquivos”</p>
          <p className="text-[11px] text-muted">
            Formatos: {FILE_EXTENSIONS.map((e) => `.${e}`).join(', ')} · Máximo 20 MB por arquivo
          </p>
        </div>
        <input
          ref={fileInput}
          type="file"
          multiple
          className="hidden"
          accept={FILE_EXTENSIONS.map((e) => `.${e}`).join(',')}
          onChange={(e) => {
            uploadFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </Modal>

      {/* Nova pasta */}
      <NewFolderModal
        open={newFolderOpen}
        parent={currentPath}
        onClose={() => setNewFolderOpen(false)}
        onSaved={() => {
          setNewFolderOpen(false);
          reload();
        }}
      />

      {/* Renomear */}
      <RenameModal
        target={renameTarget}
        onClose={() => setRenameTarget(null)}
        onSaved={() => {
          setRenameTarget(null);
          reload();
        }}
      />

      {/* Mover */}
      <MoveModal
        file={moveTarget}
        topics={topics}
        onClose={() => setMoveTarget(null)}
        onSaved={() => {
          setMoveTarget(null);
          reload();
        }}
      />

      {/* Preview */}
      <Modal open={!!previewTarget} wide title={previewTarget?.name || ''} onClose={() => setPreviewTarget(null)}>
        <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-lg bg-elevated p-4 font-mono text-xs leading-relaxed">
          {previewContent || 'Carregando...'}
        </pre>
      </Modal>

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

// ---------- Nova pasta ----------
function NewFolderModal({
  open,
  parent,
  onClose,
  onSaved,
}: {
  open: boolean;
  parent: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify } = useToast();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!name.trim()) {
      notify('Informe o nome da pasta', 'error');
      return;
    }
    setBusy(true);
    try {
      await api.post('/files/folders', { name: name.trim(), parent: parent === '/' ? '/' : parent });
      notify('Pasta criada');
      setName('');
      onSaved();
    } catch (err: any) {
      notify(err.message || 'Erro ao criar pasta', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title="Nova pasta"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={submit} loading={busy}>
            Criar
          </Button>
        </>
      }
    >
      <Field label="Nome da pasta" hint={`Será criada em: ${parent === '/' ? 'Raiz' : parent}`}>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Exercícios" autoFocus />
      </Field>
    </Modal>
  );
}

// ---------- Renomear ----------
function RenameModal({
  target,
  onClose,
  onSaved,
}: {
  target: { type: 'file' | 'folder'; item: FileEntry | FolderEntry } | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify } = useToast();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setName(target?.item.name ?? '');
  }, [target]);

  const submit = async () => {
    if (!target) return;
    if (!name.trim()) {
      notify('Informe um nome válido', 'error');
      return;
    }
    setBusy(true);
    try {
      if (target.type === 'file') {
        await api.post(`/files/${(target.item as FileEntry).id}/rename`, { name: name.trim() });
      } else {
        await api.put(`/files/folders/${(target.item as FolderEntry).id}/rename`, { name: name.trim() });
      }
      notify('Renomeado com sucesso');
      onSaved();
    } catch (err: any) {
      notify(err.message || 'Erro ao renomear', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!target}
      title={`Renomear ${target?.type === 'folder' ? 'pasta' : 'arquivo'}`}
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
      <Field label="Novo nome">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </Field>
    </Modal>
  );
}

// ---------- Mover ----------
function MoveModal({
  file,
  topics,
  onClose,
  onSaved,
}: {
  file: FileEntry | null;
  topics: Array<{ id: number; name: string; phaseName: string }>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify } = useToast();
  const [folder, setFolder] = useState('/');
  const [topicId, setTopicId] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (file) {
      setFolder('/');
      setTopicId(file.topic_id ? String(file.topic_id) : '');
    }
  }, [file]);

  const { data: folders } = useAsync<FilesResponse>(
    () => api.get<FilesResponse>('/files?folder='),
    [file ? 'open' : 'closed']
  );

  const submit = async () => {
    if (!file) return;
    setBusy(true);
    try {
      await api.post(`/files/${file.id}/move`, { folder });
      if (topicId) {
        await api.post(`/files/${file.id}/topic`, { topic_id: Number(topicId) });
      }
      notify('Arquivo movido');
      onSaved();
    } catch (err: any) {
      notify(err.message || 'Erro ao mover arquivo', 'error');
    } finally {
      setBusy(false);
    }
  };

  const flatFolders = useMemo(() => {
    const out: Array<{ id: number; name: string; path: string }> = [];
    const walk = (list: FolderEntry[], prefix: string) => {
      for (const f of list) {
        out.push({ id: f.id, name: `${prefix}${f.name}`, path: f.path });
      }
    };
    walk(folders?.folders || [], '');
    return out;
  }, [folders]);

  return (
    <Modal
      open={!!file}
      title="Mover arquivo"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={submit} loading={busy}>
            Mover
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-muted">Arquivo: {file?.name}</p>
        <Field label="Pasta de destino">
          <select className="input" value={folder} onChange={(e) => setFolder(e.target.value)}>
            <option value="/">Raiz</option>
            {flatFolders.map((f) => (
              <option key={f.id} value={f.path}>
                {f.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Associar a um assunto do roadmap">
          <select className="input" value={topicId} onChange={(e) => setTopicId(e.target.value)}>
            <option value="">Sem vínculo</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.phaseName} — {t.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
    </Modal>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Save, Download, Upload, Sun, Moon, Database, FolderOpen, Info, RotateCcw, Archive } from 'lucide-react';
import { api } from '@/services/api';
import { useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import { Badge, Button, Card, ConfirmDialog, Field } from '@/components/ui';

export default function Settings() {
  const { theme, toggleTheme, settings, setSetting, reloadSettings } = useTheme();
  const { notify } = useToast();

  const [userName, setUserName] = useState(settings.userName ?? '');
  const [dailyGoal, setDailyGoal] = useState(settings.dailyGoalMinutes ?? '60');
  const [weeklyGoal, setWeeklyGoal] = useState(settings.weeklyGoalHours ?? '10');
  const [storageDir, setStorageDir] = useState(settings.storageDir ?? 'data/files');
  const [saving, setSaving] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const restoreInput = useRef<HTMLInputElement>(null);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    setUserName(settings.userName ?? '');
    setDailyGoal(settings.dailyGoalMinutes ?? '60');
    setWeeklyGoal(settings.weeklyGoalHours ?? '10');
    setStorageDir(settings.storageDir ?? 'data/files');
  }, [settings]);

  const save = async () => {
    setSaving(true);
    try {
      await setSetting('userName', userName || 'Estudante DevTrack');
      await setSetting('dailyGoalMinutes', dailyGoal || '60');
      await setSetting('weeklyGoalHours', weeklyGoal || '10');
      await setSetting('storageDir', storageDir || 'data/files');
      notify('Configurações salvas');
      reloadSettings();
    } catch (err: any) {
      notify(err.message || 'Erro ao salvar configurações', 'error');
    } finally {
      setSaving(false);
    }
  };

  const restore = async (file: File) => {
    setRestoring(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      await api.upload('/backup/restore', fd);
      notify('Backup restaurado com sucesso');
      setConfirmRestore(false);
      window.setTimeout(() => window.location.reload(), 800);
    } catch (err: any) {
      notify(err.message || 'Erro ao restaurar backup', 'error');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold tracking-tight">Configurações</h1>
        <p className="mt-1 text-sm text-muted">Preferências, metas e backup dos seus dados</p>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Aparência">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Tema da interface</p>
              <p className="mt-0.5 text-xs text-muted">
                {theme === 'dark' ? 'Tema escuro ativo' : 'Tema claro ativo'}
              </p>
            </div>
            <Button onClick={toggleTheme}>
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
              Alternar para {theme === 'dark' ? 'claro' : 'escuro'}
            </Button>
          </div>
        </Card>

        <Card title="Perfil e metas">
          <div className="space-y-4">
            <Field label="Nome do usuário">
              <input className="input" value={userName} onChange={(e) => setUserName(e.target.value)} placeholder="Como quer ser chamado?" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Meta diária (minutos)">
                <input className="input" type="number" min={0} value={dailyGoal} onChange={(e) => setDailyGoal(e.target.value)} />
              </Field>
              <Field label="Meta semanal (horas)">
                <input className="input" type="number" min={0} step="0.5" value={weeklyGoal} onChange={(e) => setWeeklyGoal(e.target.value)} />
              </Field>
            </div>
            <Button variant="primary" onClick={save} loading={saving}>
              <Save size={15} />
              Salvar configurações
            </Button>
          </div>
        </Card>

        <Card title="Armazenamento">
          <div className="space-y-4">
            <Field label="Diretório de armazenamento" hint="Relativo à raiz do projeto. Por segurança, os arquivos ficam restritos a data/files.">
              <input className="input font-mono text-xs" value={storageDir} onChange={(e) => setStorageDir(e.target.value)} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-border bg-elevated p-3">
                <div className="flex items-center gap-2 text-xs text-muted">
                  <Database size={13} /> Banco de dados
                </div>
                <p className="mt-1.5 font-mono text-[11px] text-text">data/database/devtrack.db</p>
              </div>
              <div className="rounded-lg border border-border bg-elevated p-3">
                <div className="flex items-center gap-2 text-xs text-muted">
                  <FolderOpen size={13} /> Arquivos
                </div>
                <p className="mt-1.5 font-mono text-[11px] text-text">data/files</p>
              </div>
            </div>
            <p className="flex items-start gap-2 text-[11px] text-muted">
              <Info size={12} className="mt-0.5 shrink-0" />
              Todos os dados ficam no seu computador. Nenhuma informação é enviada para servidores externos.
            </p>
          </div>
        </Card>

        <Card title="Backup e restauração">
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <a href={api.downloadUrl('/backup/backup')} download>
                <Button variant="primary">
                  <Download size={15} />
                  Backup completo (ZIP)
                </Button>
              </a>
              <Button onClick={() => restoreInput.current?.click()} loading={restoring}>
                <Upload size={15} />
                Restaurar backup
              </Button>
              <input
                ref={restoreInput}
                type="file"
                accept=".zip"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) setConfirmRestore(true);
                  e.target.value = '';
                }}
              />
            </div>

            <div className="rounded-lg border border-border bg-elevated p-3">
              <p className="flex items-center gap-2 text-xs font-medium">
                <Archive size={13} /> O que é incluído no backup
              </p>
              <ul className="mt-2 space-y-1 text-[11px] text-muted">
                <li>• Banco de dados completo (SQLite)</li>
                <li>• Roadmap, diário, sessões, projetos e biblioteca</li>
                <li>• Todos os arquivos de data/files</li>
              </ul>
            </div>

            <p className="flex items-start gap-2 text-[11px] text-warning">
              <RotateCcw size={12} className="mt-0.5 shrink-0" />
              A restauração substitui os dados atuais. O backup é validado antes da aplicação e uma cópia de segurança do banco atual é gerada automaticamente.
            </p>
          </div>
        </Card>
      </div>

      <Card title="Sobre o DevTrack">
        <div className="space-y-2 text-xs text-muted">
          <p>
            DevTrack é um hub local de gerenciamento de estudos Full Stack. Funciona inteiramente no seu computador,
            usando Node.js, Express, SQLite e React.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Badge tone="brand">Offline</Badge>
            <Badge tone="success">Dados locais</Badge>
            <Badge>SQLite</Badge>
            <Badge>React + TypeScript</Badge>
            <Badge>Express</Badge>
          </div>
        </div>
      </Card>

      <ConfirmDialog
        open={confirmRestore}
        title="Restaurar backup"
        message="Isso substituirá todos os dados atuais pelos do arquivo ZIP selecionado. Uma cópia de segurança do banco atual é criada automaticamente antes da troca. Deseja continuar?"
        confirmLabel="Restaurar"
        danger
        onCancel={() => setConfirmRestore(false)}
        onConfirm={() => {
          const input = restoreInput.current;
          if (input?.files?.[0]) {
            restore(input.files[0]);
          } else {
            setConfirmRestore(false);
          }
        }}
      />
    </div>
  );
}

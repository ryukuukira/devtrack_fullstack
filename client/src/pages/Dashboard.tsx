import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  Clock,
  Flame,
  ListTodo,
  Play,
  BookOpen,
  FolderKanban,
  ArrowRight,
} from 'lucide-react';
import { api } from '@/services/api';
import { useAsync } from '@/hooks/useAsync';
import type { DashboardStats } from '@/lib/types';
import { Card, Badge, Button, EmptyState, Loading, ProgressBar } from '@/components/ui';
import { formatDate, formatDateTime, formatHours, TOPIC_STATUS_LABEL } from '@/lib/format';
import { useToast } from '@/contexts/ToastContext';
import { useTheme } from '@/contexts/ThemeContext';

const CHART_COLORS = ['#6366f1', '#0ea5e9', '#22c55e', '#f59e0b', '#ef4444', '#a855f7', '#14b8a6', '#ec4899'];

function StatCard({
  label,
  value,
  sub,
  icon,
  tone = 'brand',
}: {
  label: string;
  value: string;
  sub?: string;
  icon: React.ReactNode;
  tone?: 'brand' | 'success' | 'warning' | 'accent';
}) {
  const tones = {
    brand: 'bg-brand/10 text-brand',
    success: 'bg-success/10 text-success',
    warning: 'bg-warning/10 text-warning',
    accent: 'bg-accent/10 text-accent',
  };
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
          {sub && <p className="mt-1 truncate text-xs text-muted">{sub}</p>}
        </div>
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tones[tone]}`}>{icon}</div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { data, loading, error, reload } = useAsync<DashboardStats>(
    () => api.get<DashboardStats>('/stats/dashboard'),
    []
  );
  const { notify } = useToast();
  const { settings } = useTheme();
  const [starting, setStarting] = useState(false);

  const startSession = async () => {
    setStarting(true);
    try {
      await api.post('/sessions', { description: 'Sessão iniciada pelo Dashboard' });
      notify('Sessão de estudos iniciada');
    } catch (err: any) {
      notify(err.message || 'Não foi possível iniciar a sessão', 'error');
    } finally {
      setStarting(false);
    }
  };

  if (loading) return <Loading label="Carregando dashboard…" />;
  if (error)
    return (
      <Card>
        <EmptyState
          icon={<Clock size={28} />}
          title="Não foi possível carregar o dashboard"
          description={error}
          action={
            <Button variant="primary" onClick={reload}>
              Tentar novamente
            </Button>
          }
        />
      </Card>
    );

  const s = data!.summary;
  const overallProgress = s.totalTopics ? Math.round((s.completedTopics / s.totalTopics) * 100) : 0;

  const dayData = data!.charts.hoursByDay.map((d) => ({
    ...d,
    label: new Date(`${d.date}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
  }));

  const weekData = data!.charts.hoursByWeek.map((w) => ({ ...w, label: w.label ?? w.week }));

  const techData = data!.charts.techDistribution.map((t) => ({ name: t.tech, value: t.count }));

  const tooltipStyle = {
    backgroundColor: 'rgb(var(--color-surface))',
    border: '1px solid rgb(var(--color-border))',
    borderRadius: '8px',
    fontSize: '12px',
    color: 'rgb(var(--color-text))',
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Dashboard</h1>
          <p className="mt-1 text-sm text-muted">Visão geral da sua jornada de estudos Full Stack</p>
        </div>
        <Button variant="primary" onClick={startSession} loading={starting}>
          <Play size={15} />
          Iniciar sessão de estudos
        </Button>
      </header>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">Progresso geral da trilha</p>
            <p className="mt-1.5 text-3xl font-semibold tracking-tight">{overallProgress}%</p>
            <p className="mt-1 text-xs text-muted">
              {s.completedTopics} de {s.totalTopics} assuntos concluídos
            </p>
          </div>
          <div className="w-full max-w-md">
            <ProgressBar value={overallProgress} className="h-2" />
            <div className="mt-3 grid grid-cols-3 gap-3 text-center">
              <div>
                <p className="text-lg font-semibold text-success">{s.completedTopics}</p>
                <p className="text-[11px] text-muted">Concluídos</p>
              </div>
              <div>
                <p className="text-lg font-semibold text-brand">{s.inProgressTopics}</p>
                <p className="text-[11px] text-muted">Em andamento</p>
              </div>
              <div>
                <p className="text-lg font-semibold text-muted">{s.notStartedTopics}</p>
                <p className="text-[11px] text-muted">Não iniciados</p>
              </div>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Horas totais"
          value={formatHours(s.totalHours)}
          sub="Soma de todas as sessões"
          icon={<Clock size={17} />}
          tone="brand"
        />
        <StatCard
          label="Horas na semana"
          value={formatHours(s.weekHours)}
          sub="Últimos 7 dias"
          icon={<Flame size={17} />}
          tone="warning"
        />
        <StatCard
          label="Dias estudados"
          value={String(s.studyDays)}
          sub="Últimos 30 dias"
          icon={<CheckCircle2 size={17} />}
          tone="success"
        />
        <StatCard
          label="Última sessão"
          value={s.lastSession ? formatDate(s.lastSession.started_at) : '—'}
          sub={s.lastSession ? formatHours(s.lastSession.duration_seconds / 3600) : 'Nenhuma sessão registrada'}
          icon={<ListTodo size={17} />}
          tone="accent"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Horas estudadas por dia" subtitle="Últimos 14 dias">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dayData} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--color-border))" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'rgb(var(--color-muted))' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'rgb(var(--color-muted))' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [`${v}h`, 'Horas']} />
                <Bar dataKey="hours" fill="#6366f1" radius={[4, 4, 0, 0]} name="Horas" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Horas estudadas por semana" subtitle="Últimas 8 semanas">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weekData} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--color-border))" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'rgb(var(--color-muted))' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'rgb(var(--color-muted))' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [`${v}h`, 'Horas']} />
                <Line type="monotone" dataKey="hours" stroke="#0ea5e9" strokeWidth={2} dot={{ r: 3 }} name="Horas" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Evolução do progresso da trilha" subtitle="Conclusão por fase">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data!.charts.phaseProgress} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--color-border))" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: 'rgb(var(--color-muted))' }} axisLine={false} tickLine={false} unit="%" />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={130}
                  tick={{ fontSize: 10, fill: 'rgb(var(--color-muted))' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: string) => v.replace('FASE ', '').split('—')[0].trim()}
                />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [`${v}%`, 'Progresso']} />
                <Bar dataKey="progress" fill="#22c55e" radius={[0, 4, 4, 0]} name="Progresso" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Distribuição por tecnologia" subtitle="Registrada no diário">
          <div className="h-64">
            {techData.length === 0 ? (
              <EmptyState
                icon={<BookOpen size={26} />}
                title="Nenhuma tecnologia registrada"
                description="Registre tecnologias no diário para ver a distribuição de tempo."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={techData} dataKey="value" nameKey="name" innerRadius="45%" outerRadius="72%" paddingAngle={2}>
                    {techData.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card
          title="Progresso por fase"
          action={
            <Link to="/roadmap" className="flex items-center gap-1 text-xs text-brand hover:underline">
              Ver roadmap <ArrowRight size={12} />
            </Link>
          }
          padded={false}
        >
          <div className="divide-y divide-border">
            {data!.phaseProgress.map((p) => (
              <div key={p.id} className="px-5 py-3">
                <div className="mb-1.5 flex items-center justify-between gap-3">
                  <p className="truncate text-xs font-medium">{p.name}</p>
                  <span className="shrink-0 text-xs text-muted">{p.progressPercent}%</span>
                </div>
                <ProgressBar value={p.progressPercent} />
                <p className="mt-1 text-[11px] text-muted">
                  {p.completedTopics}/{p.totalTopics} concluídos
                </p>
              </div>
            ))}
          </div>
        </Card>

        <Card
          title="Próximos assuntos"
          action={
            <Link to="/roadmap" className="flex items-center gap-1 text-xs text-brand hover:underline">
              Ver todos <ArrowRight size={12} />
            </Link>
          }
          padded={false}
        >
          {data!.upcomingTopics.length === 0 ? (
            <EmptyState icon={<CheckCircle2 size={26} />} title="Tudo concluído!" description="Nenhum assunto pendente na trilha." />
          ) : (
            <ul className="divide-y divide-border">
              {data!.upcomingTopics.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium">{t.phase}</p>
                  </div>
                  <Badge tone={t.status === 'em_andamento' ? 'brand' : 'neutral'}>
                    {TOPIC_STATUS_LABEL[t.status]}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-4">
          <Card
            title="Projetos em andamento"
            action={
              <Link to="/projetos" className="flex items-center gap-1 text-xs text-brand hover:underline">
                Ver todos <ArrowRight size={12} />
              </Link>
            }
            padded={false}
          >
            {data!.activeProjects.length === 0 ? (
              <EmptyState icon={<FolderKanban size={26} />} title="Nenhum projeto ativo" description="Inicie um projeto para acompanhar seu andamento." />
            ) : (
              <ul className="divide-y divide-border">
                {data!.activeProjects.map((p) => (
                  <li key={p.id} className="px-5 py-3">
                    <p className="truncate text-sm font-medium">{p.name}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card
            title="Últimos registros do diário"
            action={
              <Link to="/diario" className="flex items-center gap-1 text-xs text-brand hover:underline">
                Ver todos <ArrowRight size={12} />
              </Link>
            }
            padded={false}
          >
            {data!.recentJournal.length === 0 ? (
              <EmptyState icon={<BookOpen size={26} />} title="Diário vazio" description="Escreva seu primeiro registro de aprendizagem." />
            ) : (
              <ul className="divide-y divide-border">
                {data!.recentJournal.map((j) => (
                  <li key={j.id} className="px-5 py-3">
                    <p className="truncate text-sm font-medium">{j.title}</p>
                    <p className="mt-0.5 text-[11px] text-muted">{formatDateTime(j.created_at)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <p className="text-center text-[11px] text-muted">
        Meta diária: {settings.dailyGoalMinutes || '60'} min · Meta semanal: {settings.weeklyGoalHours || '10'}h
      </p>
    </div>
  );
}

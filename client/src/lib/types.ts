export type TopicStatus = 'nao_iniciado' | 'em_andamento' | 'em_revisao' | 'concluido';
export type ProjectStatus = 'planejado' | 'em_andamento' | 'pausado' | 'concluido';

export interface StudyTopic {
  id: number;
  phase_id: number;
  name: string;
  status: TopicStatus;
  description: string;
  sort_order: number;
}

export interface StudyPhase {
  id: number;
  name: string;
  description: string;
  objective: string;
  priority: number;
  sort_order: number;
  topics: StudyTopic[];
  totalTopics: number;
  completedTopics: number;
  progressPercent: number;
}

export type SessionState = 'running' | 'paused' | 'finished';

export interface StudySession {
  id: number;
  phase_id: number | null;
  topic_id: number | null;
  description: string;
  started_at: string;
  ended_at: string | null;
  segment_started_at: string | null;
  duration_seconds: number;
  is_active: number;
  phase_name?: string | null;
  topic_name?: string | null;
}

/** Estado derivado de uma sessão (running = rodando, paused = pausada, finished = finalizada). */
export function sessionState(s: Pick<StudySession, 'is_active' | 'ended_at'>): SessionState {
  if (s.is_active === 1) return 'running';
  if (!s.ended_at) return 'paused';
  return 'finished';
}

export interface JournalEntry {
  id: number;
  title: string;
  content: string;
  markdown: string;
  phase_id: number | null;
  topic_id: number | null;
  session_id: number | null;
  technologies: string;
  created_at: string;
  updated_at: string;
  phase_name?: string | null;
  topic_name?: string | null;
  duration_seconds?: number | null;
}

export interface ProjectTask {
  id: number;
  project_id: number;
  title: string;
  completed: number;
  sort_order: number;
}

export interface Project {
  id: number;
  name: string;
  description: string;
  objective: string;
  technologies: string[];
  status: ProjectStatus;
  start_date: string | null;
  end_date: string | null;
  github_link: string;
  publish_link: string;
  phase_id: number | null;
  notes: string;
  phase_name?: string | null;
  tasks?: ProjectTask[];
}

export interface Resource {
  id: number;
  title: string;
  description: string;
  category: string;
  technology: string;
  url: string;
  file_path: string;
  phase_id: number | null;
  topic_id: number | null;
  notes: string;
  phase_name?: string | null;
  topic_name?: string | null;
}

export interface FileEntry {
  id: number;
  name: string;
  original_name: string;
  path: string;
  size: number;
  mime: string;
  extension: string;
  folder_id: number | null;
  topic_id: number | null;
  project_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface FolderEntry {
  id: number;
  name: string;
  path: string;
  parent_id: number | null;
  created_at: string;
}

export interface Settings {
  key: string;
  value: string;
}

export interface DashboardStats {
  phaseProgress: Array<{
    id: number;
    name: string;
    totalTopics: number;
    completedTopics: number;
    inProgressTopics: number;
    progressPercent: number;
  }>;
  summary: {
    totalTopics: number;
    completedTopics: number;
    inProgressTopics: number;
    notStartedTopics: number;
    totalHours: number;
    weekHours: number;
    studyDays: number;
    lastSession: { started_at: string; duration_seconds: number } | null;
  };
  upcomingTopics: Array<{ id: number; phase?: string; status: TopicStatus }>;
  activeProjects: Array<{ id: number; name: string; status: ProjectStatus }>;
  recentJournal: Array<{ id: number; title: string; created_at: string }>;
  charts: {
    hoursByDay: Array<{ date: string; hours: number }>;
    hoursByWeek: Array<{ week: string; label: string; hours: number }>;
    techDistribution: Array<{ tech: string; count: number }>;
    phaseProgress: Array<{ name: string; progress: number }>;
  };
}

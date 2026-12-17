import { initializeDatabase, setDb } from './db';
import { FILES_ROOT, ensureFolderChain } from './middleware/filesystem';
import path from 'path';
import fs from 'fs';

interface PhaseSeed {
  name: string;
  description: string;
  objective: string;
  priority: number;
  topics: string[];
}

const PHASES: PhaseSeed[] = [
  {
    name: 'FASE 1 — FUNDAMENTOS WEB',
    description: 'Fundamentos de HTML, CSS e versionamento de código.',
    objective: 'Criar páginas web estruturadas, estilizadas e controladas por Git.',
    priority: 1,
    topics: ['HTML5', 'CSS3', 'Box Model', 'Flexbox', 'CSS Grid', 'Responsividade', 'Git e GitHub'],
  },
  {
    name: 'FASE 2 — JAVASCRIPT',
    description: 'Linguagem JavaScript: do básico ao DOM e back-end no navegador.',
    objective: 'Dominar JavaScript para manipular páginas, eventos e consumir APIs.',
    priority: 2,
    topics: [
      'Fundamentos da linguagem',
      'Tipos de dados',
      'Variáveis',
      'Condicionais',
      'Laços de repetição',
      'Funções',
      'Arrays e objetos',
      'Métodos de arrays',
      'DOM',
      'Eventos',
      'Promises',
      'Async/Await',
      'Fetch API',
      'JSON',
      'Modularização',
      'CRUD',
    ],
  },
  {
    name: 'FASE 3 — FRONTEND PROFISSIONAL',
    description: 'React, hooks, roteamento e tipagem no frontend.',
    objective: 'Construir interfaces profissionais reativas e tipadas.',
    priority: 3,
    topics: ['React', 'Componentes', 'Props', 'State', 'Hooks', 'Context API', 'React Router', 'TypeScript', 'Next.js'],
  },
  {
    name: 'FASE 4 — BACKEND',
    description: 'Node.js, APIs REST, Express e organização de código.',
    objective: 'Criar APIs REST robustas e bem estruturadas.',
    priority: 4,
    topics: ['Node.js', 'NPM', 'HTTP', 'APIs REST', 'Express', 'Rotas', 'Controllers', 'Middlewares', 'MVC', 'Tratamento de erros'],
  },
  {
    name: 'FASE 5 — BANCO DE DADOS',
    description: 'SQL, bancos relacionais e modelagem de dados.',
    objective: 'Persistir dados com bancos relacionais e consultar com SQL.',
    priority: 5,
    topics: ['SQL', 'Bancos relacionais', 'PostgreSQL', 'MySQL', 'Relacionamentos', 'JOIN', 'Normalização', 'ORM', 'Prisma', 'Migrations'],
  },
  {
    name: 'FASE 6 — QUALIDADE E SEGURANÇA',
    description: 'Testes, autenticação e segurança de aplicações.',
    objective: 'Escrever testes e aplicar boas práticas de segurança.',
    priority: 6,
    topics: ['Testes unitários', 'Testes de integração', 'Jest', 'Cypress', 'Autenticação', 'Autorização', 'JWT', 'Hash de senhas', 'Segurança de aplicações', 'Acessibilidade'],
  },
  {
    name: 'FASE 7 — INFRAESTRUTURA',
    description: 'CLI, Linux, Docker e CI/CD.',
    objective: 'Automatizar ambientes de desenvolvimento e implantação.',
    priority: 7,
    topics: ['CLI', 'Linux', 'Docker', 'Containers', 'Docker Compose', 'CI/CD', 'GitHub Actions', 'Cloud Computing', 'Deploy', 'Kubernetes'],
  },
  {
    name: 'FASE 8 — ESPECIALIZAÇÃO',
    description: 'Padrões de projeto e novas arquiteturas.',
    objective: 'Aprofundar conhecimentos em arquiteturas e padrões avançados.',
    priority: 8,
    topics: ['SOLID', 'Design Patterns', 'Clean Architecture', 'DDD', 'Microsserviços', 'GraphQL', 'NestJS', 'Redis', 'Apache Kafka', 'WebSockets'],
  },
];

interface ProjectSeed {
  name: string;
  description: string;
  objective: string;
  technologies: string[];
  status: 'planejado' | 'em_andamento' | 'pausado' | 'concluido';
  phase: string;
  tasks: string[];
}

const PROJECTS: ProjectSeed[] = [
  {
    name: 'Site institucional responsivo',
    description: 'Página institucional com conteúdo institucional.',
    objective: 'Entregar um site responsivo em HTML, CSS e React.',
    technologies: ['HTML5', 'CSS3', 'React'],
    status: 'em_andamento',
    phase: 'FASE 1 — FUNDAMENTOS WEB',
    tasks: ['Definir escopo', 'Criar layout', 'Implementar estilos'],
  },
  {
    name: 'Aplicação CRUD com JavaScript',
    description: 'Aplicação de cadastro de dados.',
    objective: 'Praticar CRUD no front e na API.',
    technologies: ['JavaScript', 'DOM', 'Fetch API'],
    status: 'em_andamento',
    phase: 'FASE 2 — JAVASCRIPT',
    tasks: ['Modelar dados', 'Criar telas', 'Conectar API'],
  },
  {
    name: 'Loja virtual com React',
    description: 'Loja virtual interativa.',
    objective: 'Aplicar React e estado de componentes.',
    technologies: ['React', 'JavaScript'],
    status: 'planejado',
    phase: 'FASE 3 — FRONTEND PROFISSIONAL',
    tasks: ['Escolher produtos', 'Montar carrinho'],
  },
  {
    name: 'API REST com Node.js',
    description: 'API de exemplo.',
    objective: 'Implementar endpoints REST com Express.',
    technologies: ['Node.js', 'Express', 'APIs REST'],
    status: 'planejado',
    phase: 'FASE 4 — BACKEND',
    tasks: ['Definir rotas', 'Criar controllers'],
  },
  {
    name: 'Sistema completo com banco de dados',
    description: 'Projeto integrado full stack.',
    objective: 'Conectar frontend, backend e banco de dados.',
    technologies: ['React', 'Node.js', 'Prisma', 'PostgreSQL'],
    status: 'planejado',
    phase: 'FASE 5 — BANCO DE DADOS',
    tasks: ['Modelar banco', 'Integrar APIs'],
  },
  {
    name: 'Aplicação Full Stack com autenticação',
    description: 'App com login e sessões.',
    objective: 'Implementar autenticação e autorização.',
    technologies: ['React', 'Node.js', 'JWT', 'PostgreSQL'],
    status: 'planejado',
    phase: 'FASE 6 — QUALIDADE E SEGURANÇA',
    tasks: ['Definir fluxo', 'Implementar JWT'],
  },
  {
    name: 'Projeto Full Stack publicado',
    description: 'Projeto publicado com GitHub.',
    objective: 'Disponibilizar projeto publicamente.',
    technologies: ['GitHub'],
    status: 'planejado',
    phase: '',
    tasks: ['Criar repositório', 'Publicar'],
  },
];

async function main() {
  const db = await initializeDatabase();
  setDb(db);

  // Idempotência: não duplica dados já existentes
  const existing = await db.getOne<{ count: number }>(`SELECT COUNT(*) AS count FROM study_phases`);
  if ((existing?.count ?? 0) > 0) {
    console.log('[seed] Dados iniciais já existem. Nada a fazer.');
    const phases = await db.getAll<{ name: string }>(`SELECT name FROM study_phases ORDER BY sort_order`);
    const topics = await db.getAll<{ name: string }>(`SELECT name FROM study_topics ORDER BY id`);
    const projects = await db.getAll<{ name: string }>(`SELECT name FROM projects ORDER BY id`);
    console.log(`[seed] Fases: ${phases.length}, Assuntos: ${topics.length}, Projetos: ${projects.length}`);
    return;
  }

  const settings: Array<[string, string]> = [
    ['theme', 'escuro'],
    ['userName', 'Estudante DevTrack'],
    ['dailyGoalMinutes', '60'],
    ['weeklyGoalHours', '10'],
    ['storageDir', 'data/files'],
    ['appName', 'DevTrack'],
  ];
  for (const [key, value] of settings) {
    await db.runAll(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [key, value]
    );
  }

  for (const phase of PHASES) {
    const info = await db.getOne<{ id: number }>(
      `INSERT INTO study_phases (name, description, objective, priority, sort_order)
       VALUES (?, ?, ?, ?, ?)
       RETURNING id`,
      [phase.name, phase.description, phase.objective, phase.priority, PHASES.indexOf(phase)]
    );
    const phaseId = info ? info.id : -1;
    if (phaseId < 0) throw new Error(`Falha ao criar fase ${phase.name}`);
    for (let i = 0; i < phase.topics.length; i++) {
      await db.runAll(
        `INSERT INTO study_topics (phase_id, name, status, sort_order) VALUES (?, ?, ?, ?)`,
        [phaseId, phase.topics[i], 'nao_iniciado', i]
      );
    }
  }

  for (const project of PROJECTS) {
    let phaseId: number | null = null;
    if (project.phase) {
      const phaseRow = await db.getOne<{ id: number }>(
        `SELECT id FROM study_phases WHERE name = ?`,
        [project.phase]
      );
      phaseId = phaseRow ? phaseRow.id : null;
    }
    await db.runAll(
      `INSERT INTO projects (name, description, objective, technologies, status, phase_id, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        project.name,
        project.description,
        project.objective,
        JSON.stringify(project.technologies),
        project.status,
        phaseId,
        '',
      ]
    );
    const lastId = await db.getOne<{ lastid: number }>(
      `SELECT last_insert_rowid() AS lastid`
    );
    for (let i = 0; i < project.tasks.length; i++) {
      await db.runAll(
        `INSERT INTO project_tasks (project_id, title, sort_order) VALUES (?, ?, ?)`,
        [lastId ? lastId.lastid : null, project.tasks[i], i]
      );
    }
  }

  // Estrutura inicial de pastas de arquivos
  const defaultFolders = [
    'Fase-01-Fundamentos-Web/HTML5',
    'Fase-01-Fundamentos-Web/CSS3',
    'Fase-01-Fundamentos-Web/Git-GitHub',
    'Fase-02-JavaScript/Fundamentos',
    'Fase-02-JavaScript/DOM',
    'Fase-02-JavaScript/APIs',
    'Fase-03-Frontend/React',
    'Fase-03-Frontend/TypeScript',
    'Fase-03-Frontend/NextJS',
    'Fase-04-Backend',
    'Fase-05-Banco-de-Dados',
    'Fase-06-Qualidade-e-Seguranca',
    'Fase-07-Infraestrutura',
    'Fase-08-Especializacao',
    'Projetos',
    'Anotacoes',
    'Referencias',
  ];
  for (const rel of defaultFolders) {
    const abs = path.join(FILES_ROOT, rel);
    await ensureFolderChain(abs);
    const parts = rel.split('/');
    let currentRel = '';
    for (const part of parts) {
      currentRel = currentRel ? `${currentRel}/${part}` : part;
      const absPart = path.join(FILES_ROOT, currentRel);
      const existing = await db.getOne<{ id: number }>(`SELECT id FROM file_folders WHERE path = ?`, [currentRel]);
      if (!existing) {
        const parentRel = currentRel.includes('/') ? currentRel.substring(0, currentRel.lastIndexOf('/')) : '/';
        let parentId: number | null = null;
        if (parentRel !== '/') {
          const parentRow = await db.getOne<{ id: number }>(`SELECT id FROM file_folders WHERE path = ?`, [parentRel]);
          parentId = parentRow?.id ?? null;
        }
        await db.runAll(
          `INSERT INTO file_folders (name, path, parent_id) VALUES (?, ?, ?)`,
          [part, currentRel, parentId]
        );
      }
    }
  }

  console.log('[seed] Dados iniciais criados.');
  const phases = await db.getAll<{ name: string }>(`SELECT name FROM study_phases ORDER BY sort_order`);
  const topics = await db.getAll<{ name: string }>(`SELECT name FROM study_topics ORDER BY id`);
  const projects = await db.getAll<{ name: string }>(`SELECT name FROM projects ORDER BY id`);
  console.log(`[seed] Fases: ${phases.length}, Assuntos: ${topics.length}, Projetos: ${projects.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

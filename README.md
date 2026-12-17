# DevTrack

**DevTrack** é um hub local para gerenciar a jornada de estudos Full Stack. Tudo roda na sua
máquina: React + TypeScript + Vite no front, Node + Express + TypeScript + SQLite no back.
Sem serviços externos, sem contas, sem dados na nuvem.

- 8 módulos funcionais: Dashboard, Roadmap, Diário, Sessões, Arquivos, Projetos, Biblioteca e Configurações.
- Persistência real em SQLite (migrations versionadas) + armazenamento físico de arquivos em `data/files`.
- Cronômetro persistente que sobrevive a F5/fechamento do navegador, sem contar tempo pausado.
- Backup completo em ZIP com restauração validada antes de tocar nos dados atuais.
- Tema escuro por padrão, tema claro alternável, layout minimalista estilo Notion/Linear.

---

## Sumário

1. [Requisitos](#requisitos)
2. [Instalação](#instalação)
3. [Executando](#executando)
4. [Scripts disponíveis](#scripts-disponíveis)
5. [Estrutura de pastas](#estrutura-de-pastas)
6. [Onde os dados ficam](#onde-os-dados-ficam)
7. [Módulos](#módulos)
8. [API](#api)
9. [Banco de dados e migrations](#banco-de-dados-e-migrations)
10. [Backup e restauração](#backup-e-restauração)
11. [Segurança do gerenciador de arquivos](#segurança-do-gerenciador-de-arquivos)
12. [Testes](#testes)
13. [Build de produção](#build-de-produção)
14. [Troubleshooting](#troubleshooting)

---

## Requisitos

| Item | Versão | Observação |
|---|---|---|
| Node.js | **24.x** (mín. 22.5) | Obrigatório o módulo nativo `node:sqlite`. |
| npm | 10 ou superior | Qualquer versão recente funciona. |
| Windows / macOS / Linux | — | Testado no Windows 11. |

> **Por que Node 24?**
> O projeto usa `node:sqlite`, o driver SQLite embutido no Node. Isso dispensa compilação de
> binários nativos e funciona 100% offline. As versões 22.5+ já possuem o módulo, mas a 24.x é a
> recomendada (é a LTS atual e foi a testada aqui).

Verifique sua instalação:

```bash
node -v
npm -v
```

---

## Instalação

Clone/copie a pasta do projeto e, na raiz dele, execute:

```bash
npm run setup
```

Esse comando:

1. instala as dependências da raiz (`concurrently`);
2. instala as dependências de `server/` e `client/`;
3. aplica as migrations do banco (`data/database/devtrack.db`);
4. popula o banco com o conteúdo inicial (roadmap, projetos, pastas padrão e configurações).

O seed é **idempotente**: rodar de novo não duplica nada.

<details>
<summary>Instalação manual (equivalente)</summary>

```bash
npm install
npm --prefix server install
npm --prefix client install
npm run db:migrate
npm run db:seed
```

</details>

---

## Executando

```bash
npm run dev
```

Sobe os dois serviços em um único terminal:

| Serviço | URL | Observação |
|---|---|---|
| Frontend (Vite) | http://localhost:5173 | Proxy de `/api` → `http://localhost:3001` |
| Backend (Express) | http://localhost:3001 | API REST + health check em `/health` |

Para encerrar: `Ctrl + C` no terminal.

---

## Scripts disponíveis

Todos executáveis a partir da **raiz** do projeto:

| Comando | O que faz |
|---|---|
| `npm run setup` | Instalação completa (deps + migrations + seed). |
| `npm run dev` | Sobe backend e frontend juntos. |
| `npm run dev:server` | Sobe só o backend (porta 3001). |
| `npm run dev:client` | Sobe só o frontend (porta 5173). |
| `npm run db:migrate` | Aplica migrations pendentes. |
| `npm run db:seed` | Popula dados iniciais (idempotente). |
| `npm run test` | Suíte de integração da API (84 asserções). |
| `npm run cleanup` | Remove os registros criados pelos testes. |
| `npm run typecheck` | `tsc --noEmit` no server e no client. |
| `npm run build` | Build de produção do client + compilação do server. |
| `npm run start:server` | Executa o backend compilado (`server/dist/index.js`). |

Variáveis de ambiente opcionais (crie um `.env` na raiz do `server/`):

| Variável | Padrão | Descrição |
|---|---|---|
| `PORT` | `3001` | Porta do backend. |

---

## Estrutura de pastas

```
DevTrack/
├── package.json              # scripts orquestradores (raiz)
├── README.md
├── .gitignore
│
├── client/                   # Frontend React + TypeScript + Vite
│   ├── index.html
│   ├── vite.config.ts        # porta 5173 + proxy /api -> 3001
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   └── src/
│       ├── main.tsx          # bootstrap React
│       ├── App.tsx           # rotas
│       ├── index.css         # tema (variáveis CSS) + componentes base
│       ├── components/
│       │   ├── Layout.tsx    # sidebar + cabeçalho
│       │   └── ui.tsx        # Card, Button, Badge, Modal, Toast, Field...
│       ├── contexts/
│       │   ├── ThemeContext.tsx
│       │   └── ToastContext.tsx
│       ├── hooks/useAsync.ts
│       ├── lib/
│       │   ├── types.ts      # tipos + helper sessionState()
│       │   └── format.ts     # formatação de data/hora/bytes/duração
│       ├── services/api.ts   # cliente HTTP
│       └── pages/            # uma página por módulo
│           ├── Dashboard.tsx
│           ├── Roadmap.tsx
│           ├── Journal.tsx
│           ├── Sessions.tsx
│           ├── Files.tsx
│           ├── Projects.tsx
│           ├── Library.tsx
│           └── Settings.tsx
│
├── server/                   # Backend Node + Express + TypeScript
│   ├── package.json
│   ├── tsconfig.json
│   ├── scripts/
│   │   ├── test-api.js           # suíte de integração
│   │   └── cleanup-test-data.js  # limpa registros de teste
│   └── src/
│       ├── index.ts           # bootstrap do Express
│       ├── db/
│       │   ├── index.ts       # wrapper do node:sqlite + runner de migrations
│       │   └── migrations/    # 001_initial_schema.sql, 002_session_segment.sql
│       ├── middleware/
│       │   ├── filesystem.ts  # raiz de arquivos, anti path-traversal, validações
│       │   └── validate.ts    # validação de body com zod
│       ├── lib/response.ts
│       └── routes/            # settings, phases, sessions, journal, projects,
│                              # resources, files, stats, backup
│
└── data/                     # DADOS REAIS — não versionar
    ├── database/devtrack.db   # banco SQLite
    └── files/                 # arquivos enviados pelo usuário
```

---

## Onde os dados ficam

Tudo é **local**. Nenhuma informação sai do seu computador.

| O quê | Caminho |
|---|---|
| Banco de dados | `data/database/devtrack.db` |
| Arquivos enviados | `data/files/` |
| Staging de backup/restauração | `data/tmp/` (cópia de segurança em `data/tmp/safety/`) |
| Backup gerado | baixado pelo navegador para a pasta de downloads |

Para fazer um backup manual basta copiar a pasta `data/` inteira.

---

## Módulos

### Dashboard
Progresso geral da trilha, horas totais/semanais, dias estudados, última sessão e quatro
gráficos (14 dias, 8 semanas, progresso por fase, distribuição por tecnologia) alimentados por
dados reais do banco. Botão para iniciar sessão de estudos direto dali.

### Roadmap
8 fases pré-definidas e **editáveis**. Criar, editar e excluir fases e assuntos; reordenar
assuntos (▲/▼); prioridade de 1 a 5; status por assunto (não iniciado, em andamento, em revisão,
concluído). O progresso de cada fase é recalculado automaticamente a partir dos assuntos.

### Diário
Registros em Markdown com modelo rápido (O que estudei / O que aprendi / O que não entendi /
Dificuldades / Como resolvi / Próximo passo). Busca textual, filtro por fase, por tecnologia e
por intervalo de datas. Registros podem ser vinculados a uma sessão de estudo.

### Sessões (cronômetro)
- **Rodando** → o cronômetro conta a partir do último segmento iniciado.
- **Pausada** → o tempo acumulado fica congelado; o período pausado **não** é contabilizado.
- **Finalizada** → entra no histórico e nas estatísticas.

O tempo é persistido no SQLite, então fechar o navegador ou dar F5 não perde nada. Ao finalizar,
o app oferece criar um registro no diário já preenchido com fase, assunto e duração.

### Gerenciador de Arquivos
Armazenamento físico real em `data/files`. Envio por botão ou arrastar-e-soltar, navegação por
pastas com breadcrumb, criar/renomear/mover/excluir arquivos e pastas, pré-visualização de
arquivos de texto, download, busca, filtro por extensão e vínculo de arquivo com um assunto do
roadmap.

### Projetos
CRUD de projetos práticos com objetivo, tecnologias, status (planejado, em andamento, pausado,
concluído), datas, links de GitHub/publicação, notas e lista de tarefas com progresso.

### Biblioteca
Catálogo de materiais de referência (documentação, curso, vídeo, artigo, livro, repositório,
tutorial), com busca, filtro por categoria, vínculo com fase/assunto e link externo.

### Configurações
Nome do usuário, metas diária (minutos) e semanal (horas), alternância de tema, indicação dos
caminhos de armazenamento e **backup/restauração**.

---

## API

Base: `http://localhost:3001/api`. Todas as respostas de erro usam o formato
`{ "error": "mensagem" }`.

| Recurso | Endpoints principais |
|---|---|
| Configurações | `GET /settings`, `PUT /settings/:key` |
| Roadmap | `GET /phases`, `POST /phases`, `PUT /phases/:id`, `DELETE /phases/:id`, `POST /phases/:id/topics`, `PUT /phases/topics/:id`, `PATCH /phases/topics/:id/status`, `POST /phases/topics/:id/reorder`, `DELETE /phases/topics/:id` |
| Sessões | `GET /sessions`, `POST /sessions`, `POST /sessions/:id/pause`, `POST /sessions/:id/resume`, `POST /sessions/:id/stop`, `POST /sessions/:id/complete`, `DELETE /sessions/:id` |
| Diário | `GET /journal`, `GET /journal/:id`, `POST /journal`, `PUT /journal/:id`, `DELETE /journal/:id` |
| Projetos | `GET /projects`, `GET /projects/:id`, `POST /projects`, `PUT /projects/:id`, `DELETE /projects/:id`, `POST /projects/:id/tasks`, `PUT /projects/project_tasks/:id`, `DELETE /projects/project_tasks/:id` |
| Biblioteca | `GET /resources`, `POST /resources`, `PUT /resources/:id`, `DELETE /resources/:id` |
| Arquivos | `GET /files`, `POST /files/folders`, `PUT /files/folders/:id/rename`, `DELETE /files/folders/:id`, `POST /files/upload`, `GET /files/:id/download`, `GET /files/:id/preview`, `POST /files/:id/rename`, `POST /files/:id/move`, `POST /files/:id/topic`, `DELETE /files/:id` |
| Estatísticas | `GET /stats/dashboard` |
| Backup | `GET /backup/backup`, `POST /backup/restore` |
| Saúde | `GET /health` (fora de `/api`) |

---

## Banco de dados e migrations

O schema vive em SQL puro versionado em `server/src/db/migrations/`. As migrations são aplicadas
automaticamente **a cada boot do servidor** — não é preciso rodar nada manualmente depois da
instalação.

| Migration | Conteúdo |
|---|---|
| `001_initial_schema.sql` | 11 tabelas: `settings`, `study_phases`, `study_topics`, `study_sessions`, `study_journal`, `projects`, `project_tasks`, `resources`, `file_folders`, `files`, `schema_migrations`. |
| `002_session_segment.sql` | Adiciona `study_sessions.segment_started_at` (marcação do início do segmento atual) para que o tempo pausado não seja contabilizado. |

O controle de versão fica na tabela `schema_migrations` (`version` + `applied_at`). Para criar uma
nova migration, basta criar o arquivo `.sql` em `server/src/db/migrations/` — ela será aplicada
na próxima inicialização.

```bash
npm run db:migrate   # aplica manualmente (o boot também aplica)
```

---

## Backup e restauração

**Gerar:** Configurações → *Backup completo (ZIP)*. O arquivo contém:

```
database/devtrack.db   # banco SQLite completo
files/                 # todos os arquivos de data/files
```

**Restaurar:** Configurações → *Restaurar backup* → selecione o ZIP.

O processo é seguro por ordem:

1. o ZIP é extraído em uma pasta temporária dentro do projeto (`data/tmp/`, com proteção contra
   *zip slip*);
2. o banco extraído é validado — precisa ter o cabeçalho `SQLite format 3`;
3. **só depois** uma cópia de segurança do banco atual é criada em `data/tmp/safety/devtrack.db`;
4. os arquivos e o banco são substituídos;
5. a conexão é reaberta e a tabela `files` é reindexada a partir do disco.

Se a validação falhar, nada do que está em produção é tocado.

---

## Segurança do gerenciador de arquivos

- Todos os caminhos são resolvidos dentro de `data/files`. Qualquer tentativa de escapar
  (`../../`, `..\`, caminho absoluto) é rejeitada com HTTP 400.
- Nomes de arquivo/pasta são validados: sem separadores, sem caracteres de controle, sem
  caracteres reservados do Windows, sem `.`/`..`, máximo de 255 caracteres.
- Extensões permitidas no upload: `pdf`, `docx`, `txt`, `md`, `html`, `css`, `js`, `ts`, `json`,
  `zip`, `png`, `jpg`, `svg`.
- Tamanho máximo por arquivo: **20 MB**.
- Arquivos com o mesmo nome não sobrescrevem o existente — a API retorna erro.
- Pastas só podem ser excluídas quando estão vazias.

---

## Testes

A suíte de integração sobe um servidor já rodando em `http://localhost:3001` e exercita a API de
verdade (CRUD completo, validações, bloqueio de path traversal, bloqueio de `.exe`, backup e
estatísticas).

```bash
# terminal 1
npm run dev

# terminal 2
npm test
```

Resultado esperado: **84 asserções, 0 falhas**.

Para limpar os registros criados pelos testes:

```bash
npm run cleanup
```

---

## Build de produção

```bash
npm run build
```

- `client/dist/` — bundle estático do frontend.
- `server/dist/` — backend compilado ( rode com `npm run start:server` ).

Para servir o frontend compilado, qualquer servidor estático serve `client/dist`; lembre-se de
configurar o proxy de `/api` para `http://localhost:3001`.

---

## Troubleshooting

**`Error: Cannot find module 'node:sqlite'`**
A versão do Node é antiga. Atualize para o Node 24 (`node -v` para conferir).

**`'tsx' não é reconhecido como um comando` / `'vite' não é reconhecido`**
As dependências do `server/` e do `client/` não estão instaladas. Rode `npm run setup` (ou
`npm --prefix server install` e `npm --prefix client install`).

**`EADDRINUSE: address already in use :::3001`**
Já existe um DevTrack rodando. Encerre o processo anterior ou mude a porta:
`$env:PORT=3002; npm run dev:server` e ajuste o proxy em `client/vite.config.ts`.

**`Cannot find module ... esbuild` / build do Vite falha**
O npm 12 bloqueia scripts de instalação por padrão. Aprove e reconstrua:

```bash
npm --prefix client install-scripts approve esbuild
npm --prefix client rebuild esbuild
```

**A tela fica carregando e o console mostra erro de rede**
O backend não está rodando ou está em outra porta. Confira
`http://localhost:3001/health` — deve responder `{"status":"ok"}`.

**O cronômetro não aparece como "em andamento"**
Verifique se há sessão ativa no banco: `GET /api/sessions`. Uma sessão antiga com
`is_active = 1` e `ended_at = NULL` é tratada como pausada (pode ser retomada ou finalizada pela
própria tela).

**Quero começar do zero**
Pare o servidor, apague `data/database/devtrack.db` e `data/files/`, rode `npm run setup`.

---

## Stack

| Camada | Tecnologia |
|---|---|
| Frontend | React 18, TypeScript, Vite 5, Tailwind CSS 3, Lucide Icons, Recharts, React Router |
| Backend | Node.js 24, Express 4, TypeScript, Zod, Multer, JSZip |
| Banco | SQLite via `node:sqlite` (nativo, sem dependência nativa) |
| Extras | `concurrently` (dev unificado), `tsx` (execução TS) |

---

Licença: uso pessoal. Feito para acompanhar estudos de desenvolvimento Full Stack.

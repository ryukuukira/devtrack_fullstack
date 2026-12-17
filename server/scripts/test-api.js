// Teste de integração da API do DevTrack
const BASE = 'http://localhost:3001/api';

let pass = 0;
let fail = 0;
const failures = [];

function check(name, cond, extra = '') {
  if (cond) { pass++; console.log(`  OK   ${name}`); }
  else { fail++; failures.push(name); console.log(`  FAIL ${name} ${extra}`); }
}

async function req(method, path, body, isForm = false) {
  const opts = { method };
  if (body !== undefined) {
    if (isForm) opts.body = body;
    else { opts.body = JSON.stringify(body); opts.headers = { 'Content-Type': 'application/json' }; }
  }
  const res = await fetch(BASE + path, opts);
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, json, headers: res.headers };
}

/** Aguarda N milissegundos (usado para validar o acúmulo real de tempo). */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  console.log('\n=== 1. ROADMAP / FASES ===');
  let r = await req('GET', '/phases');
  check('GET /phases retorna 8 fases', r.status === 200 && r.json.length === 8, `status=${r.status} len=${r.json?.length}`);
  const phases = r.json;
  const fase1 = phases[0];
  check('Fase 1 tem 7 assuntos', fase1.topics.length === 7, `len=${fase1.topics.length}`);
  const totalTopicos = phases.reduce((s, p) => s + p.topics.length, 0);
  check('Total de 82 assuntos', totalTopicos === 82, `total=${totalTopicos}`);
  check(
    'Progresso da fase é coerente com os assuntos concluídos',
    fase1.progressPercent === Math.round((fase1.completedTopics / fase1.totalTopics) * 100),
    `pct=${fase1.progressPercent} concluidos=${fase1.completedTopics}/${fase1.totalTopics}`
  );

  r = await req('POST', '/phases', { name: 'FASE TESTE', description: 'desc', objective: 'obj', priority: 2 });
  check('POST /phases cria fase', r.status === 200 && r.json.id > 0, JSON.stringify(r.json));
  const faseTesteId = r.json.id;

  r = await req('POST', `/phases/${faseTesteId}/topics`, { name: 'Assunto Teste', status: 'nao_iniciado', description: 'x' });
  check('POST /phases/:id/topics cria assunto', r.status === 200 && r.json.id > 0, JSON.stringify(r.json));
  const topicTesteId = r.json.id;

  r = await req('PATCH', `/phases/topics/${topicTesteId}/status`, { status: 'concluido' });
  check('PATCH status marca concluído', r.status === 200 && r.json.status === 'concluido', JSON.stringify(r.json));

  r = await req('GET', `/phases/${faseTesteId}`);
  check('Progresso da fase recalcula (1/1 = 100%)', r.json.progressPercent === 100, `pct=${r.json.progressPercent}`);

  r = await req('POST', `/phases/topics/${topicTesteId}/reorder`, { direction: 'up' });
  check('POST reorder responde ok', r.status === 200, JSON.stringify(r.json));

  r = await req('PUT', `/phases/${faseTesteId}`, { name: 'FASE TESTE EDITADA', description: 'd2', objective: 'o2', priority: 1 });
  check('PUT /phases/:id edita fase', r.status === 200, JSON.stringify(r.json));

  r = await req('DELETE', `/phases/topics/${topicTesteId}`);
  check('DELETE topic remove assunto', r.status === 200, JSON.stringify(r.json));
  r = await req('DELETE', `/phases/${faseTesteId}`);
  check('DELETE phase remove fase', r.status === 200, JSON.stringify(r.json));

  r = await req('POST', '/phases', { name: '', description: '', objective: '', priority: 2 });
  check('Validação rejeita nome vazio', r.status === 400, `status=${r.status}`);

  console.log('\n=== 2. SESSÕES ===');
  r = await req('POST', '/sessions', { phase_id: fase1.id, topic_id: fase1.topics[0].id, description: 'Sessão de teste' });
  check('POST /sessions inicia sessão', r.status === 200 && r.json.is_active === true, JSON.stringify(r.json));
  const sessId = (await req('GET', '/sessions')).json[0].id;

  const sessState = async () => (await req('GET', '/sessions')).json.find((s) => s.id === sessId);

  let s0 = await sessState();
  check('Sessão nova fica rodando (is_active=1)', s0.is_active === 1, `is_active=${s0?.is_active}`);
  check('Sessão nova registra início do segmento', !!s0.segment_started_at, JSON.stringify(s0));

  // Aguarda ~1.3s para garantir tempo mensurável no primeiro segmento
  await sleep(1300);

  r = await req('POST', `/sessions/${sessId}/pause`);
  check('POST /sessions/:id/pause pausa', r.status === 200 && r.json.paused === true, JSON.stringify(r.json));
  s0 = await sessState();
  check('Sessão pausada: is_active=0', s0.is_active === 0, `is_active=${s0?.is_active}`);
  check('Sessão pausada: ended_at continua vazio', !s0.ended_at, `ended_at=${s0?.ended_at}`);
  check('Sessão pausada: segmento é zerado', !s0.segment_started_at, `seg=${s0?.segment_started_at}`);
  check('Sessão pausada: tempo acumulado > 0', s0.duration_seconds >= 1, `dur=${s0?.duration_seconds}`);

  r = await req('POST', `/sessions/${sessId}/pause`);
  check('Pausar duas vezes é bloqueado', r.status === 400, `status=${r.status}`);
  r = await req('POST', `/sessions/${sessId}/resume`);
  check('POST /sessions/:id/resume retoma', r.status === 200 && r.json.resumed === true, JSON.stringify(r.json));
  s0 = await sessState();
  check('Sessão retomada: is_active=1', s0.is_active === 1, `is_active=${s0?.is_active}`);
  check('Sessão retomada: novo início de segmento', !!s0.segment_started_at, JSON.stringify(s0));
  const segmentStart = new Date(s0.segment_started_at).getTime();
  check('Segmento retomado é posterior ao início original', segmentStart > new Date(s0.started_at).getTime(), `${s0.segment_started_at} > ${s0.started_at}`);

  r = await req('POST', `/sessions/${sessId}/resume`);
  check('Retomar duas vezes é bloqueado', r.status === 400, `status=${r.status}`);

  r = await req('POST', `/sessions/${sessId}/stop`);
  check('POST /sessions/:id/stop finaliza', r.status === 200 && r.json.stopped === true, JSON.stringify(r.json));
  s0 = await sessState();
  check('Sessão finalizada: ended_at preenchido', !!s0.ended_at, `ended_at=${s0?.ended_at}`);
  check('Sessão finalizada: is_active=0', s0.is_active === 0);
  check('Sessão finalizada: tempo acumulado > 0', s0.duration_seconds >= 1, `dur=${s0?.duration_seconds}`);

  r = await req('POST', `/sessions/${sessId}/stop`);
  check('Finalizar duas vezes é idempotente', r.status === 200 && r.json.alreadyStopped === true, JSON.stringify(r.json));

  r = await req('POST', `/sessions/${sessId}/resume`);
  check('Sessão finalizada não pode ser retomada', r.status === 400, `status=${r.status}`);

  // Pausa não deve contabilizar o tempo: o segmento é zerado e o acumulado permanece
  r = await req('POST', '/sessions', { description: 'Sessão para teste de pausa' });
  const sessId2 = (await req('GET', '/sessions')).json.find((s) => s.description === 'Sessão para teste de pausa').id;
  await req('POST', `/sessions/${sessId2}/pause`);
  const pausedRow = (await req('GET', '/sessions')).json.find((s) => s.id === sessId2);
  await req('POST', `/sessions/${sessId2}/resume`);
  const resumedRow = (await req('GET', '/sessions')).json.find((s) => s.id === sessId2);
  check('Tempo acumulado não cresce durante a pausa', pausedRow.duration_seconds === resumedRow.duration_seconds,
    `pausa=${pausedRow?.duration_seconds} retomada=${resumedRow?.duration_seconds}`);
  await req('POST', `/sessions/${sessId2}/stop`);
  await req('DELETE', `/sessions/${sessId2}`);
  await req('DELETE', `/sessions/${sessId}`);

  console.log('\n=== 3. DIÁRIO ===');
  r = await req('POST', '/journal', {
    title: 'Registro de teste', content: 'O QUE ESTUDEI: React\nO QUE APRENDI: Hooks',
    markdown: '# Teste', phase_id: fase1.id, topic_id: fase1.topics[0].id,
    technologies: ['React', 'TypeScript'], created_at: new Date().toISOString()
  });
  check('POST /journal cria registro', r.status === 200, JSON.stringify(r.json));
  r = await req('GET', '/journal');
  check('GET /journal lista registros', r.status === 200 && r.json.length >= 1, `len=${r.json?.length}`);
  const journalId = r.json[0].id;
  r = await req('GET', '/journal?search=Hooks');
  check('Filtro por busca funciona', r.json.length >= 1, `len=${r.json?.length}`);
  r = await req('GET', '/journal?technology=React');
  check('Filtro por tecnologia funciona', r.json.length >= 1, `len=${r.json?.length}`);
  r = await req('PUT', `/journal/${journalId}`, {
    title: 'Registro editado', content: 'conteudo editado', markdown: '', phase_id: fase1.id,
    topic_id: fase1.topics[0].id, technologies: ['React'], created_at: new Date().toISOString()
  });
  check('PUT /journal/:id edita', r.status === 200, JSON.stringify(r.json));
  r = await req('GET', `/journal/${journalId}`);
  check('Registro mantém texto', r.json.content === 'conteudo editado', r.json?.content);
  await req('DELETE', `/journal/${journalId}`);

  console.log('\n=== 4. PROJETOS E TAREFAS ===');
  r = await req('GET', '/projects');
  const seedProjects = r.json.filter(p => p.name !== 'Projeto Teste');
  check('Projetos iniciais preservados (7)', seedProjects.length === 7, `len=${seedProjects.length}`);
  const proj = seedProjects[0];
  check('Projeto inicial tem tarefas', Array.isArray(proj.tasks) && proj.tasks.length > 0);
  r = await req('POST', '/projects', {
    name: 'Projeto Teste', description: 'd', objective: 'o', technologies: ['React'],
    status: 'em_andamento', start_date: '2026-01-01', end_date: null,
    github_link: '', publish_link: '', phase_id: fase1.id, notes: ''
  });
  check('POST /projects cria projeto', r.status === 200, JSON.stringify(r.json));
  const projId = (await req('GET', '/projects')).json.find(p => p.name === 'Projeto Teste').id;
  r = await req('POST', `/projects/${projId}/tasks`, { title: 'Tarefa 1' });
  check('POST /projects/:id/tasks cria tarefa', r.status === 200, JSON.stringify(r.json));
  const taskId = (await req('GET', `/projects/${projId}`)).json.tasks[0].id;
  r = await req('PUT', `/projects/project_tasks/${taskId}`, { completed: 1 });
  check('PUT task marca concluída', r.status === 200, JSON.stringify(r.json));
  r = await req('GET', `/projects/${projId}`);
  check('Tarefa consta como concluída', r.json.tasks[0].completed === 1);
  r = await req('DELETE', `/projects/project_tasks/${taskId}`);
  check('DELETE task remove', r.status === 200, JSON.stringify(r.json));
  r = await req('DELETE', `/projects/${projId}`);
  check('DELETE /projects/:id remove projeto', r.status === 200, JSON.stringify(r.json));

  console.log('\n=== 5. RECURSOS ===');
  r = await req('POST', '/resources', {
    title: 'Doc React', description: 'Documentação oficial', category: 'Documentação',
    technology: 'React', url: 'https://react.dev', file_path: '', phase_id: fase1.id,
    topic_id: fase1.topics[0].id, notes: ''
  });
  check('POST /resources cria recurso', r.status === 200, JSON.stringify(r.json));
  const resId = (await req('GET', '/resources')).json[0].id;
  r = await req('GET', '/resources?search=React');
  check('Busca de recursos funciona', r.json.length >= 1);
  r = await req('PUT', `/resources/${resId}`, {
    title: 'Doc React editada', description: 'x', category: 'Artigo', technology: 'React',
    url: 'https://react.dev', file_path: '', phase_id: fase1.id, topic_id: fase1.topics[0].id, notes: ''
  });
  check('PUT /resources/:id edita', r.status === 200, JSON.stringify(r.json));
  r = await req('DELETE', `/resources/${resId}`);
  check('DELETE /resources/:id remove', r.status === 200, JSON.stringify(r.json));

  console.log('\n=== 6. ARQUIVOS ===');
  r = await req('GET', '/files');
  check('GET /files lista raiz', r.status === 200 && Array.isArray(r.json.folders), JSON.stringify(r.json).slice(0, 120));
  check('Pastas padrão foram criadas', r.json.folders.length >= 8, `folders=${r.json.folders?.length}`);

  r = await req('POST', '/files/folders', { name: 'Pasta-Teste', parent: '/' });
  check('POST /files/folders cria pasta', r.status === 200 && r.json.id > 0, JSON.stringify(r.json));

  // Upload via multipart
  const fd = new FormData();
  fd.append('file', new Blob(['conteudo de teste\nlinha 2'], { type: 'text/plain' }), 'nota.txt');
  fd.append('folder', 'Pasta-Teste');
  r = await req('POST', '/files/upload', fd, true);
  check('POST /files/upload envia arquivo', r.status === 200 && r.json.success === true, JSON.stringify(r.json));

  r = await req('GET', '/files?folder=Pasta-Teste');
  check('Arquigo aparece na listagem', r.json.files.length === 1, `files=${r.json.files?.length}`);
  const fileId = r.json.files[0]?.id;
  check('Tamanho do arquivo calculado', r.json.files[0]?.size > 0, `size=${r.json.files[0]?.size}`);

  r = await req('GET', `/files/${fileId}/preview`);
  check('GET preview retorna conteúdo', r.status === 200 && String(r.json).includes('conteudo de teste'), JSON.stringify(r.json).slice(0, 80));

  r = await req('POST', `/files/${fileId}/rename`, { name: 'renomeado.txt' });
  check('POST rename renomeia arquivo', r.status === 200, JSON.stringify(r.json));
  r = await req('GET', '/files?folder=Pasta-Teste');
  check('Nome novo persistido', r.json.files[0]?.name === 'renomeado.txt', r.json.files[0]?.name);

  // Path traversal
  r = await req('GET', '/files?folder=../../../../Windows');
  check('Path traversal bloqueado', r.status === 400, `status=${r.status}`);
  r = await req('POST', '/files/folders', { name: '../fora', parent: '/' });
  check('Nome com traversal bloqueado', r.status === 400, `status=${r.status}`);

  // Extensão não permitida
  const fd2 = new FormData();
  fd2.append('file', new Blob(['exe'], { type: 'application/x-msdownload' }), 'malware.exe');
  fd2.append('folder', '/');
  r = await req('POST', '/files/upload', fd2, true);
  check('Upload de .exe bloqueado', r.status === 400, `status=${r.status}`);

  r = await req('POST', `/files/${fileId}/topic`, { topic_id: fase1.topics[0].id });
  check('Associar arquivo a assunto', r.status === 200, JSON.stringify(r.json));

  r = await req('DELETE', `/files/${fileId}`);
  check('DELETE arquivo remove', r.status === 200, JSON.stringify(r.json));

  // Limpeza da pasta de teste
  const folderList = await req('GET', '/files');
  const testFolder = folderList.json.folders.find(f => f.name === 'Pasta-Teste');
  if (testFolder) {
    await req('DELETE', `/files/folders/${testFolder.id}`);
  }
  const remaining = await req('GET', '/files');
  check('Pasta de teste removida', !remaining.json.folders.find(f => f.name === 'Pasta-Teste'));

  console.log('\n=== 7. CONFIGURAÇÕES ===');
  r = await req('GET', '/settings');
  check('GET /settings retorna configurações', r.status === 200 && r.json.length >= 5, `len=${r.json?.length}`);
  r = await req('PUT', '/settings/dailyGoalMinutes', { value: '120' });
  check('PUT /settings/:key atualiza', r.status === 200, JSON.stringify(r.json));
  r = await req('GET', '/settings');
  const goal = r.json.find(s => s.key === 'dailyGoalMinutes');
  check('Valor persistido no banco', goal?.value === '120', JSON.stringify(goal));

  console.log('\n=== 8. ESTATÍSTICAS ===');
  r = await req('GET', '/stats/dashboard');
  check('GET /stats/dashboard responde', r.status === 200, `status=${r.status}`);
  check('Resumo com contadores reais', typeof r.json.summary.totalTopics === 'number', JSON.stringify(r.json?.summary));
  check('Gráficos com séries', Array.isArray(r.json.charts.hoursByDay) && r.json.charts.hoursByDay.length === 14, `len=${r.json.charts?.hoursByDay?.length}`);
  check('Horas por semana (8 semanas)', r.json.charts.hoursByWeek.length === 8);
  check('Progresso por fase calculado', r.json.charts.phaseProgress.length === 8);

  console.log('\n=== 9. BACKUP ===');
  r = await req('GET', '/backup/backup');
  check('GET /backup/backup gera ZIP', r.status === 200 && r.headers.get('content-type') === 'application/zip', `status=${r.status} type=${r.headers.get('content-type')}`);

  // --- Round-trip: gera backup, apaga um marcador, restaura e confere que o dado voltou ---
  const markerTitle = 'Marcador de backup';
  r = await req('POST', '/journal', {
    title: markerTitle, content: 'conteudo do marcador', markdown: 'conteudo do marcador',
    technologies: [], created_at: new Date().toISOString(),
  });
  check('Registro marcador criado para o teste de backup', r.status === 200, JSON.stringify(r.json));
  const markerId = r.json.id;

  const zipRes = await fetch(BASE + '/backup/backup');
  const zipBuffer = Buffer.from(await zipRes.arrayBuffer());
  check('ZIP do backup tem conteúdo', zipBuffer.length > 1000, `bytes=${zipBuffer.length}`);

  await req('DELETE', `/journal/${markerId}`);
  r = await req('GET', '/journal');
  check('Marcador removido antes da restauração', !r.json.find((j) => j.id === markerId));

  const fdBackup = new FormData();
  fdBackup.append('file', new Blob([zipBuffer], { type: 'application/zip' }), 'backup-teste.zip');
  r = await req('POST', '/backup/restore', fdBackup, true);
  check('POST /backup/restore restaura o backup', r.status === 200 && r.json.success === true, JSON.stringify(r.json));

  r = await req('GET', '/journal');
  check('Dados reaparecem após a restauração', !!r.json.find((j) => j.title === markerTitle), `len=${r.json?.length}`);
  r = await req('GET', '/phases');
  check('Roadmap intacto após a restauração', r.status === 200 && r.json.length === 8, `len=${r.json?.length}`);

  // Remove o marcador restaurado
  const markerAfter = (await req('GET', '/journal')).json.find((j) => j.title === markerTitle);
  if (markerAfter) await req('DELETE', `/journal/${markerAfter.id}`);

  // ZIP inválido é rejeitado sem tocar nos dados
  const fdBad = new FormData();
  fdBad.append('file', new Blob(['isto nao e um zip valido'], { type: 'application/zip' }), 'invalido.zip');
  r = await req('POST', '/backup/restore', fdBad, true);
  check('Backup inválido é rejeitado', r.status === 400, `status=${r.status}`);
  r = await req('GET', '/phases');
  check('Dados continuam intactos após recusa', r.status === 200 && r.json.length === 8, `len=${r.json?.length}`);

  console.log('\n========================================');
  console.log(`PASSOU: ${pass} | FALHOU: ${fail}`);
  if (failures.length) console.log('Falhas:\n - ' + failures.join('\n - '));
  process.exit(fail > 0 ? 1 : 0);
})().catch(e => { console.error('ERRO GERAL:', e); process.exit(1); });

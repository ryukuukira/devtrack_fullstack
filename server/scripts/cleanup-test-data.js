// Limpa registros criados pelos testes de integração, preservando os dados iniciais (seed).
const BASE = 'http://localhost:3001/api';

(async () => {
  const req = async (method, path, body) => {
    const opts = { method };
    if (body !== undefined) {
      opts.body = JSON.stringify(body);
      opts.headers = { 'Content-Type': 'application/json' };
    }
    const res = await fetch(BASE + path, opts);
    const text = await res.text();
    try { return JSON.parse(text); } catch { return text; }
  };

  // Projetos de teste
  const projects = await req('GET', '/projects');
  for (const p of projects) {
    if (p.name === 'Projeto Teste') {
      await req('DELETE', `/projects/${p.id}`);
      console.log(`Projeto removido: ${p.name}`);
    }
  }

  // Registros de diário de teste
  const journal = await req('GET', '/journal');
  for (const j of journal) {
    if (
      j.title === 'Registro de teste' ||
      j.title === 'Registro editado' ||
      j.title === 'Registro criado pela interface' ||
      j.title.startsWith('Sessão de estudo -')
    ) {
      await req('DELETE', `/journal/${j.id}`);
      console.log(`Registro removido: ${j.title}`);
    }
  }

  // Assuntos alterados por testes de interface (o seed cria tudo como "não iniciado")
  const phases = await req('GET', '/phases');
  for (const p of phases) {
    for (const t of p.topics) {
      if (t.status !== 'nao_iniciado') {
        await req('PATCH', `/phases/topics/${t.id}/status`, { status: 'nao_iniciado' });
        console.log(`Assunto resetado: ${t.name}`);
      }
    }
  }

  // Sessões de teste (todas: a base está vazia de uso real)
  const sessions = await req('GET', '/sessions');
  for (const s of sessions) {
    await req('DELETE', `/sessions/${s.id}`);
    console.log(`Sessão removida: #${s.id}`);
  }

  // Restaura metas padrão
  await req('PUT', '/settings/dailyGoalMinutes', { value: '60' });
  await req('PUT', '/settings/weeklyGoalHours', { value: '10' });
  await req('PUT', '/settings/userName', { value: 'Estudante DevTrack' });
  await req('PUT', '/settings/theme', { value: 'escuro' });

  console.log('Limpeza concluída.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

import { initializeDatabase, setDb } from './db';
import routesRouter from './routes';

dotenv.config();

const PORT = Number(process.env.PORT) || 3001;
const ROOT = path.resolve(__dirname, '..', '..');

async function main() {
  const db = await initializeDatabase();
  setDb(db);

  const app = express();
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  app.use('/api', routesRouter);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'devtrack-server' });
  });

  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(err);
    const status = err.status || 500;
    res.status(status).json({ error: err.message || 'Erro interno do servidor' });
  });

  app.listen(PORT, () => {
    console.log(`[DevTrack] Servidor rodando em http://localhost:${PORT}`);
    console.log(`[DevTrack] Banco: ${path.resolve(ROOT, 'data', 'database', 'devtrack.db')}`);
  });
}

main().catch((err) => {
  console.error('[DevTrack] Falha ao iniciar o servidor:', err);
  process.exit(1);
});

import { Router } from 'express';
import { getDb, resetDatabase } from '../db';
import { ok, badRequest } from '../lib/response';
import JSZip from 'jszip';
import { promises as fs } from 'fs';
import type { Dirent } from 'fs';
import path from 'path';
import multer from 'multer';
import { randomUUID } from 'crypto';

const router = Router();

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 500 * 1024 * 1024 } });

const DATA_DIR = path.resolve(__dirname, '..', '..', '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'database', 'devtrack.db');
const FILES_DIR = path.join(DATA_DIR, 'files');
/**
 * Área temporária de staging da restauração.
 * Fica dentro da pasta do projeto (nada é gravado fora de DevTrack).
 */
const TMP_DIR = path.join(DATA_DIR, 'tmp');

/**
 * GET /api/backup/backup -> gera um ZIP com o banco e os arquivos.
 */
router.get('/backup', async (_req, res) => {
  try {
    const zip = new JSZip();

    if (await fs.access(DB_PATH).then(() => true, () => false)) {
      zip.file('database/devtrack.db', await fs.readFile(DB_PATH));
    }

    const walk = async (dir: string, prefix: string) => {
      let entries: Dirent[];
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const abs = path.join(dir, entry.name);
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          zip.folder(rel);
          await walk(abs, rel);
        } else {
          zip.file(rel, await fs.readFile(abs));
        }
      }
    };
    await walk(FILES_DIR, 'files');

    const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    res.setHeader('Content-Disposition', `attachment; filename="devtrack-backup-${new Date().toISOString().slice(0, 10)}.zip"`);
    res.setHeader('Content-Type', 'application/zip');
    res.send(buffer);
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

/**
 * POST /api/backup/restore -> restaura a partir de um ZIP enviado.
 * O ZIP é validado em uma pasta temporária antes de tocar nos dados atuais.
 */
router.post('/restore', upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    if (!file) return badRequest(res, 'Nenhum arquivo de backup enviado');

    const zip = await JSZip.loadAsync(file.buffer);

    const dbEntry = zip.file('database/devtrack.db');
    if (!dbEntry) {
      return badRequest(res, 'Backup inválido: arquivo "database/devtrack.db" não encontrado');
    }

    const tempDir = path.join(TMP_DIR, `restore-${randomUUID()}`);
    await fs.mkdir(tempDir, { recursive: true });

    try {
      // Extrai tudo para a área temporária
      for (const name of Object.keys(zip.files)) {
        const entry = zip.files[name];
        if (entry.dir) continue;
        const dest = path.join(tempDir, name);
        if (!dest.startsWith(tempDir)) continue; // proteção contra zip slip
        await fs.mkdir(path.dirname(dest), { recursive: true });
        const content = await entry.async('nodebuffer');
        await fs.writeFile(dest, content);
      }

      // Valida o banco restaurado
      const stagedDb = path.join(tempDir, 'database', 'devtrack.db');
      const stagedDbBuffer = await fs.readFile(stagedDb);
      if (stagedDbBuffer.length < 100 || stagedDbBuffer.subarray(0, 15).toString('utf8') !== 'SQLite format 3') {
        return badRequest(res, 'Backup inválido: o banco de dados não pôde ser validado');
      }

      // Cópia de segurança do banco atual (mantém sempre a mais recente)
      const safetyDir = path.join(TMP_DIR, 'safety');
      await fs.mkdir(safetyDir, { recursive: true });
      if (await fs.access(DB_PATH).then(() => true, () => false)) {
        await fs.copyFile(DB_PATH, path.join(safetyDir, 'devtrack.db'));
        console.log(`[backup] Cópia de segurança do banco atual em: ${path.join(safetyDir, 'devtrack.db')}`);
      }

      // Aplica os arquivos restaurados
      const stagedFiles = path.join(tempDir, 'files');
      if (await fs.access(stagedFiles).then(() => true, () => false)) {
        await fs.rm(FILES_DIR, { recursive: true, force: true });
        await fs.mkdir(FILES_DIR, { recursive: true });
        const copyTree = async (src: string, dest: string) => {
          const entries = await fs.readdir(src, { withFileTypes: true });
          await fs.mkdir(dest, { recursive: true });
          for (const e of entries) {
            const s = path.join(src, e.name);
            const d = path.join(dest, e.name);
            if (e.isDirectory()) await copyTree(s, d);
            else await fs.copyFile(s, d);
          }
        };
        await copyTree(stagedFiles, FILES_DIR);
      }

      // Aplica o banco restaurado
      await fs.copyFile(stagedDb, DB_PATH);

      // Reabre a conexão com o novo banco
      await resetDatabase();

      // Reindexa os arquivos no banco (paths podem ter mudado)
      await reindexFiles();

      ok(res, { success: true, message: 'Backup restaurado com sucesso' });
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
      // Remove pastas de staging antigas (mantém apenas a cópia de segurança)
      try {
        const entries = await fs.readdir(TMP_DIR, { withFileTypes: true });
        for (const e of entries) {
          if (e.isDirectory() && e.name.startsWith('restore-')) {
            await fs.rm(path.join(TMP_DIR, e.name), { recursive: true, force: true });
          }
        }
      } catch {
        /* TMP_DIR pode não existir */
      }
    }
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

/**
 * Reindexa a tabela files a partir do disco após uma restauração.
 */
async function reindexFiles(): Promise<void> {
  const db = getDb();
  const rows = await db.getAll<{ id: number; path: string }>(`SELECT id, path FROM files`);
  for (const row of rows) {
    const abs = path.join(FILES_DIR, row.path);
    const exists = await fs.access(abs).then(() => true, () => false);
    if (!exists) {
      await db.runAll(`DELETE FROM files WHERE id = ?`, [row.id]);
    } else {
      const stat = await fs.stat(abs);
      await db.runAll(`UPDATE files SET size = ?, updated_at = datetime('now') WHERE id = ?`, [stat.size, row.id]);
    }
  }
  // Garante que toda pasta física exista como registro
  const folders = await db.getAll<{ id: number; path: string }>(`SELECT id, path FROM file_folders`);
  for (const folder of folders) {
    const abs = path.join(FILES_DIR, folder.path);
    await fs.mkdir(abs, { recursive: true });
  }
}

export default router;

import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { getDb } from '../db';
import { ok, badRequest, notFound } from '../lib/response';
import { validate } from '../middleware/validate';
import {
  FILES_ROOT,
  ALLOWED_EXTENSIONS,
  MAX_FILE_SIZE,
  isValidEntryName,
  resolveInside,
  toRelPath,
  ensureFolderChain,
} from '../middleware/filesystem';

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, FILES_ROOT),
    filename: (_req, file, cb) => {
      cb(null, 'upload_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9) + path.extname(file.originalname));
    }
  }),
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).replace('.', '').toLowerCase();
    if (ALLOWED_EXTENSIONS.includes(ext)) cb(null, true);
    else cb(null, false);
  },
  limits: { fileSize: MAX_FILE_SIZE }
});

const router = Router();

const folderBodySchema = z.object({
  name: z.string().min(1),
  parent: z.string().default('/'),
});
const renameBodySchema = z.object({ name: z.string().min(1) });
const moveBodySchema = z.object({ folder: z.string().default('/') });
const topicBodySchema = z.object({ topic_id: z.number().int().optional(), project_id: z.number().int().optional() });

// ---------- helpers ----------

interface FileRow {
  id: number; name: string; original_name: string; path: string; size: number;
  mime: string; extension: string; folder_id: number | null; topic_id: number | null;
  project_id: number | null; created_at: string; updated_at: string;
}

interface FolderRow {
  id: number; name: string; path: string; parent_id: number | null; created_at: string;
}

function isDirectChild(relPath: string, base: string): boolean {
  if (base === '') return !relPath.includes('/');
  if (!relPath.startsWith(base + '/')) return false;
  const rest = relPath.substring(base.length + 1);
  return !rest.includes('/');
}

async function listForBase(db: ReturnType<typeof getDb>, base: string) {
  const folderRows = await db.getAll<FolderRow>(`SELECT * FROM file_folders`);
  const fileRows = await db.getAll<FileRow>(`SELECT * FROM files`);
  const folders = folderRows.filter((f) => isDirectChild(f.path, base));
  const files = fileRows.filter((f) => isDirectChild(f.path, base));
  return { folders, files };
}

// ---------- GET list ----------

router.get('/', async (req, res) => {
  try {
    const folder = (req.query.folder as string) || '/';
    const resolved = resolveInside(folder === '/' ? '' : folder);
    if (!resolved) return badRequest(res, 'Caminho inválido');
    const search = req.query.search as string | undefined;
    const ext = req.query.ext as string | undefined;
    const base = toRelPath(resolved) === '' ? '' : toRelPath(resolved);
    const { folders, files } = await listForBase(getDb(), base);
    let f = folders.map((x) => x);
    let fl = files.map((x) => ({ ...x }));
    if (search) {
      f = f.filter((x) => x.name.toLowerCase().includes(String(search).toLowerCase()));
      fl = fl.filter((x) => x.name.toLowerCase().includes(String(search).toLowerCase()));
    }
    if (ext) {
      const target = String(ext).toLowerCase().replace(/^\./, '');
      f = f.filter((x) => x.name.toLowerCase().endsWith('.' + target));
      fl = fl.filter((x) => x.extension === target || x.name.toLowerCase().endsWith('.' + target));
    }
    ok(res, { currentPath: base || '/', folders: f, files: fl });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

// ---------- upload ----------

router.post('/upload', validate(z.object({ folder: z.string().default('/') })), upload.single('file'), async (req, res) => {
  try {
    const data = (req as any).body as { folder?: string };
    const file = (req as any).file;
    if (!file) return badRequest(res, 'Nenhum arquivo enviado');
    const originalName = path.basename(file.originalname);
    if (!isValidEntryName(originalName)) return badRequest(res, 'Nome de arquivo inválido');
    const destRel = (data.folder as string) || '/';
    if (!resolveInside(destRel)) return badRequest(res, 'Caminho de pasta inválido');
    // Move the file into the target folder (if any) keeping o nome original
    const sourcePath = file.path as string;
    let finalAbs = sourcePath;
    if (destRel !== '/') {
      const targetDir = resolveInside(destRel);
      if (!targetDir) return badRequest(res, 'Caminho de pasta inválido');
      await ensureFolderChain(targetDir);
      finalAbs = path.join(targetDir, originalName);
      if (await fs.promises.stat(finalAbs).then(() => true, () => false)) {
        await fs.promises.unlink(sourcePath);
        return badRequest(res, 'Já existe um arquivo com esse nome na pasta');
      }
      await fs.promises.rename(sourcePath, finalAbs);
    } else {
      finalAbs = path.join(FILES_ROOT, originalName);
      if (await fs.promises.stat(finalAbs).then(() => true, () => false)) {
        await fs.promises.unlink(sourcePath);
        return badRequest(res, 'Já existe um arquivo com esse nome');
      }
      await fs.promises.rename(sourcePath, finalAbs);
    }
    const relPath = toRelPath(finalAbs);
    const stat = await fs.promises.stat(finalAbs);
    const ext = path.extname(originalName).replace('.', '').toLowerCase();
    const exists = await getDb().getOne<{ id: number }>(`SELECT id FROM files WHERE path = ?`, [relPath]);
    if (exists) return badRequest(res, 'Já existe um arquivo com esse nome');
    await getDb().runAll(
      `INSERT INTO files (name, original_name, path, size, mime, extension, topic_id, project_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, datetime('now'), datetime('now'))`,
      [path.basename(finalAbs), originalName, relPath, stat.size, file.mimetype || '', ext]
    );
    ok(res, { success: true, file: { name: path.basename(finalAbs), path: relPath } });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

// ---------- get by id / download / preview ----------

router.get('/:id', async (req, res) => {
  try {
    const rows = await getDb().getAll<FileRow>(`SELECT * FROM files WHERE id = ?`, [Number(req.params.id)]);
    if (rows.length === 0) return notFound(res, 'Arquivo não encontrado');
    ok(res, rows[0]);
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.get('/:id/download', async (req, res) => {
  try {
    const rows = await getDb().getAll<FileRow>(`SELECT * FROM files WHERE id = ?`, [Number(req.params.id)]);
    if (rows.length === 0) return notFound(res, 'Arquivo não encontrado');
    const abs = resolveInside(rows[0].path);
    if (!abs) return notFound(res, 'Caminho inválido');
    res.download(abs, rows[0].name);
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.get('/:id/preview', async (req, res) => {
  try {
    const rows = await getDb().getAll<FileRow>(`SELECT * FROM files WHERE id = ?`, [Number(req.params.id)]);
    if (rows.length === 0) return notFound(res, 'Arquivo não encontrado');
    const abs = resolveInside(rows[0].path);
    if (!abs) return notFound(res, 'Caminho inválido');
    if (!['txt', 'md', 'html', 'css', 'js', 'ts', 'json'].includes(rows[0].extension)) {
      return notFound(res, 'Formato não suportado para preview');
    }
    const content = await fs.promises.readFile(abs, 'utf8');
    res.type('text/plain');
    res.send(content);
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

// ---------- rename / move / associate / delete file ----------

router.post('/:id/rename', validate(renameBodySchema), async (req, res) => {
  try {
    const data = (req as any).body as { name: string };
    if (!isValidEntryName(data.name)) return badRequest(res, 'Nome inválido');
    const rows = await getDb().getAll<FileRow>(`SELECT * FROM files WHERE id = ?`, [Number(req.params.id)]);
    if (rows.length === 0) return notFound(res, 'Arquivo não encontrado');
    const abs = resolveInside(rows[0].path);
    if (!abs) return notFound(res, 'Caminho inválido');
    const newPath = path.join(path.dirname(abs), data.name);
    if (await fs.promises.access(newPath).then(() => true, () => false)) {
      return badRequest(res, 'Já existe um arquivo com esse nome');
    }
    await fs.promises.rename(abs, newPath);
    await getDb().runAll(
      `UPDATE files SET name = ?, path = ?, updated_at = datetime('now') WHERE id = ?`,
      [data.name, toRelPath(newPath), Number(req.params.id)]
    );
    ok(res, { updated: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.post('/:id/move', validate(moveBodySchema), async (req, res) => {
  try {
    const data = (req as any).body as { folder: string };
    if (!resolveInside(data.folder)) return badRequest(res, 'Caminho de pasta inválido');
    const rows = await getDb().getAll<FileRow>(`SELECT * FROM files WHERE id = ?`, [Number(req.params.id)]);
    if (rows.length === 0) return notFound(res, 'Arquivo não encontrado');
    const abs = resolveInside(rows[0].path);
    if (!abs) return notFound(res, 'Caminho inválido');
    const targetDir = resolveInside(data.folder);
    if (!targetDir) return badRequest(res, 'Caminho de pasta inválido');
    await ensureFolderChain(targetDir);
    const baseName = path.basename(abs);
    const newAbs = path.join(targetDir, baseName);
    if (newAbs !== abs) {
      if (await fs.promises.access(newAbs).then(() => true, () => false)) {
        return badRequest(res, 'Já existe um arquivo com esse nome');
      }
      await fs.promises.rename(abs, newAbs);
    }
    await getDb().runAll(
      `UPDATE files SET path = ?, updated_at = datetime('now') WHERE id = ?`,
      [toRelPath(newAbs), Number(req.params.id)]
    );
    ok(res, { success: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.post('/:id/topic', validate(topicBodySchema), async (req, res) => {
  try {
    const data = (req as any).body as { topic_id?: number; project_id?: number };
    await getDb().runAll(
      `UPDATE files SET topic_id = ?, project_id = ? WHERE id = ?`,
      [data.topic_id ?? null, data.project_id ?? null, Number(req.params.id)]
    );
    ok(res, { success: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const rows = await getDb().getAll<FileRow>(`SELECT * FROM files WHERE id = ?`, [Number(req.params.id)]);
    if (rows.length === 0) return notFound(res, 'Arquivo não encontrado');
    const abs = resolveInside(rows[0].path);
    if (abs) await fs.promises.unlink(abs);
    await getDb().runAll(`DELETE FROM files WHERE id = ?`, [Number(req.params.id)]);
    ok(res, { deleted: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

// ---------- folders ----------

async function createFolderRow(db: ReturnType<typeof getDb>, absDir: string): Promise<number> {
  const rel = toRelPath(absDir);
  const existing = await db.getOne<{ id: number }>(`SELECT id FROM file_folders WHERE path = ?`, [rel]);
  if (existing) return existing.id;
  const base = rel === '' ? '/' : rel;
  // find parent folder id
  let parentId: number | null = null;
  if (base !== '/') {
    const parentAbs = resolveInside(base);
    if (parentAbs) {
      const parentRel = toRelPath(parentAbs);
      const parent = await db.getOne<{ id: number }>(`SELECT id FROM file_folders WHERE path = ?`, [parentRel]);
      parentId = parent?.id ?? null;
    }
  }
  const info = await db.getOne<{ id: number }>(
    `INSERT INTO file_folders (name, path, parent_id) VALUES (?, ?, ?) RETURNING id`,
    [path.basename(absDir), rel, parentId]
  );
  return info?.id ?? -1;
}

router.post('/folders', validate(folderBodySchema), async (req, res) => {
  try {
    const data = (req as any).body as { name: string; parent: string };
    if (!isValidEntryName(data.name)) return badRequest(res, 'Nome inválido');
    const targetAbs = resolveInside(data.parent === '/' ? '' : data.parent);
    if (!targetAbs) return badRequest(res, 'Caminho de pasta inválido');
    const dirAbs = path.join(targetAbs, data.name);
    if (!resolveInside(toRelPath(dirAbs))) return badRequest(res, 'Caminho inválido');
    await ensureFolderChain(dirAbs);
    const db = getDb();
    const id = await createFolderRow(db, dirAbs);
    ok(res, { success: true, id, path: toRelPath(dirAbs) });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.put('/folders/:id/rename', validate(renameBodySchema), async (req, res) => {
  try {
    const data = (req as any).body as { name: string };
    if (!isValidEntryName(data.name)) return badRequest(res, 'Nome inválido');
    const rows = await getDb().getAll<FolderRow>(`SELECT * FROM file_folders WHERE id = ?`, [Number(req.params.id)]);
    if (rows.length === 0) return notFound(res, 'Pasta não encontrada');
    const oldAbs = resolveInside(rows[0].path);
    if (!oldAbs) return notFound(res, 'Caminho inválido');
    const newAbs = path.join(path.dirname(oldAbs), data.name);
    if (await fs.promises.stat(newAbs).then(() => true, () => false)) {
      return badRequest(res, 'Já existe uma pasta com esse nome');
    }
    await fs.promises.rename(oldAbs, newAbs);
    // Update children paths in DB
    const prefix = rows[0].path.endsWith('/') ? rows[0].path : rows[0].path + '/';
    const newPrefix = toRelPath(newAbs) + '/';
    const allFolders = await getDb().getAll<FolderRow>(`SELECT id, path FROM file_folders`);
    for (const f of allFolders) {
      if (f.path.startsWith(prefix)) {
        await getDb().runAll(`UPDATE file_folders SET path = ? WHERE id = ?`, [newPrefix + f.path.substring(prefix.length), f.id]);
      }
    }
    const allFiles = await getDb().getAll<FileRow>(`SELECT id, path FROM files`);
    for (const f of allFiles) {
      if (f.path.startsWith(prefix)) {
        await getDb().runAll(`UPDATE files SET path = ? WHERE id = ?`, [newPrefix + f.path.substring(prefix.length), f.id]);
      }
    }
    await getDb().runAll(`UPDATE file_folders SET name = ?, path = ?, updated_at = datetime('now') WHERE id = ?`, [data.name, toRelPath(newAbs), Number(req.params.id)]);
    ok(res, { updated: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

router.delete('/folders/:id', async (req, res) => {
  try {
    const rows = await getDb().getAll<FolderRow>(`SELECT * FROM file_folders WHERE id = ?`, [Number(req.params.id)]);
    if (rows.length === 0) return notFound(res, 'Pasta não encontrada');
    const abs = resolveInside(rows[0].path);
    if (!abs) return notFound(res, 'Caminho inválido');
    // must be empty
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(abs, { withFileTypes: true });
    } catch {
      entries = [];
    }
    if (entries.length > 0) {
      return badRequest(res, 'Pasta não vazia');
    }
    await fs.promises.rmdir(abs);
    await getDb().runAll(`DELETE FROM file_folders WHERE id = ?`, [Number(req.params.id)]);
    ok(res, { deleted: true });
  } catch (err: any) {
    badRequest(res, err.message);
  }
});

export default router;
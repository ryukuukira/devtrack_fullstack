import { DatabaseSync, StatementSync } from 'node:sqlite';
import path from 'path';
import fs from 'fs';

/**
 * Camada de acesso ao SQLite usando o módulo nativo do Node (node:sqlite).
 * Dispensa compilação de binários nativos e funciona offline.
 */

export interface QueryResult {
  changes: number;
  lastID: number;
}

export interface SqliteDatabase {
  runAll: (sql: string, params?: unknown[]) => QueryResult;
  getAll: <T = any>(sql: string, params?: unknown[]) => T[];
  getOne: <T = any>(sql: string, params?: unknown[]) => T | undefined;
  exec: (sql: string) => void;
  close: () => void;
  raw: DatabaseSync;
}

let currentDb: SqliteDatabase | null = null;

export function getDb(): SqliteDatabase {
  if (!currentDb) throw new Error('Banco de dados ainda não inicializado');
  return currentDb;
}

export function setDb(db: SqliteDatabase): void {
  currentDb = db;
}

export function closeDatabase(): void {
  if (currentDb) {
    try {
      currentDb.close();
    } catch {
      /* já fechado */
    }
    currentDb = null;
  }
}

/**
 * Reabre o banco de dados a partir do arquivo em disco.
 * Usado após restauração de backup.
 */
export async function resetDatabase(dbPath?: string): Promise<SqliteDatabase> {
  closeDatabase();
  const db = await initializeDatabase(dbPath);
  setDb(db);
  return db;
}

function sanitizeParams(params: unknown[]): any[] {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (typeof p === 'number' || typeof p === 'string' || typeof p === 'bigint') return p;
    if (p instanceof Uint8Array) return p;
    return String(p);
  });
}

export async function initializeDatabase(dbPath?: string): Promise<SqliteDatabase> {
  const root = path.resolve(__dirname, '..', '..', '..');
  const dbFile = dbPath || path.resolve(root, 'data', 'database', 'devtrack.db');
  fs.mkdirSync(path.dirname(dbFile), { recursive: true });

  const raw = new DatabaseSync(dbFile);

  const db: SqliteDatabase = {
    raw,
    exec: (sql: string) => raw.exec(sql),
    close: () => raw.close(),
    runAll: (sql: string, params: unknown[] = []) => {
      const stmt: StatementSync = raw.prepare(sql);
      const result = stmt.run(...(sanitizeParams(params) as any[]));
      return { changes: Number(result.changes), lastID: Number(result.lastInsertRowid) };
    },
    getAll: <T = any>(sql: string, params: unknown[] = []) => {
      const stmt = raw.prepare(sql);
      return stmt.all(...(sanitizeParams(params) as any[])) as T[];
    },
    getOne: <T = any>(sql: string, params: unknown[] = []) => {
      const stmt = raw.prepare(sql);
      return (stmt.get(...(sanitizeParams(params) as any[])) as T) ?? undefined;
    },
  };

  await runMigrations(db);
  return db;
}

async function runMigrations(db: SqliteDatabase): Promise<void> {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const migrationsDir = path.resolve(__dirname, 'migrations');
  fs.mkdirSync(migrationsDir, { recursive: true });

  const appliedRows = db.getAll<{ version: string }>(
    `SELECT version FROM schema_migrations ORDER BY version`
  );
  const applied = new Set(appliedRows.map((r) => r.version));

  const migrationFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of migrationFiles) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    const statements = sql
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const stmt of statements) {
      db.exec(stmt);
    }
    db.runAll(`INSERT INTO schema_migrations (version) VALUES (?)`, [file]);
    console.log(`[migracao] aplicado: ${file}`);
  }
}

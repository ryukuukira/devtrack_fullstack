import path from 'path';
import fs from 'fs';

// Raiz física de arquivos do DevTrack: <projeto>/data/files
export const FILES_ROOT = path.resolve(__dirname, '..', '..', '..', 'data', 'files');

// Extensões permitidas para upload
export const ALLOWED_EXTENSIONS = [
  'pdf', 'docx', 'txt', 'md', 'html', 'css', 'js', 'ts', 'json', 'zip', 'png', 'jpg', 'svg',
];

export const TEXT_PREVIEW_EXTENSIONS = ['txt', 'md', 'html', 'css', 'js', 'ts', 'json'];

export const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20 MB

/**
 * Valida um nome de arquivo ou pasta (sem separadores de caminho).
 */
export function isValidEntryName(name: string): boolean {
  if (!name || name.length > 255) return false;
  if (name === '.' || name === '..') return false;
  if (/[/\\]/.test(name)) return false;
  // Bloqueia caracteres de controle e nomes reservados do Windows
  if (/[\x00-\x1f<>:"|?*]/.test(name)) return false;
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name)) return false;
  return true;
}

/**
 * Resolve um caminho relativo dentro de FILES_ROOT com proteção contra path traversal.
 * Retorna null se o caminho escapar da raiz.
 */
export function resolveInside(relPath: string): string | null {
  const clean = (relPath || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  const abs = path.resolve(FILES_ROOT, clean);
  if (abs === FILES_ROOT || abs.startsWith(FILES_ROOT + path.sep)) {
    return abs;
  }
  return null;
}

/**
 * Converte caminho absoluto em caminho relativo (com barras normais) para o banco.
 */
export function toRelPath(absPath: string): string {
  return path.relative(FILES_ROOT, absPath).replace(/\\/g, '/');
}

/**
 * Garante que a pasta física exista (mkdir -p) e registra a cadeia de pastas no banco.
 */
export async function ensureFolderChain(absPath: string): Promise<void> {
  if (!absPath.startsWith(FILES_ROOT)) throw new Error('Caminho fora da raiz de arquivos');
  fs.mkdirSync(absPath, { recursive: true });
}

/**
 * Lista imediata de pastas físicas filhas de um caminho.
 */
export function physicalSubfolders(absPath: string): string[] {
  return fs
    .readdirSync(absPath, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
}

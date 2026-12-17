export function ok<T>(res: any, data: T): void {
  res.json(data);
}

export function fail(res: any, status: number, message: string): void {
  res.status(status).json({ error: message });
}

export function badRequest(res: any, message: string): void {
  fail(res, 400, message);
}

export function notFound(res: any, message?: string): void {
  fail(res, 404, message || 'Recurso não encontrado');
}

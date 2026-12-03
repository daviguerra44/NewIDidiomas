import { AcademyError } from './errors';
import { clean } from './validation';

const maxFileSize = 40 * 1024 * 1024;
const videoType = /^video\/[\w.+-]+$/i;

function httpsUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url;
  } catch {
    // Invalid URLs are rejected by the caller.
  }
  return null;
}

export async function materialForm(request: Request) {
  const length = Number(request.headers.get('content-length'));
  if (length > maxFileSize + 1024 * 1024) throw new AcademyError('O arquivo deve ter até 40 MB.', 413);
  try {
    return await request.formData();
  } catch {
    throw new AcademyError('Dados inválidos.');
  }
}

export async function materialSource(form: FormData, bucket: R2Bucket | undefined, prefix: string) {
  const file = form.get('file');
  const link = clean(form.get('externalUrl'), 1000);
  const externalUrl = link ? httpsUrl(link) : null;
  if (link && !externalUrl) throw new AcademyError('Informe um link HTTPS válido.');
  const kind = clean(form.get('kind'), 20);
  if (!(file instanceof File) || !file.size) {
    if (!externalUrl) throw new AcademyError('Envie um arquivo ou informe um link HTTPS.');
    return { kind: ['pdf', 'video', 'link'].includes(kind) ? kind : 'link', objectKey: null, mimeType: null, sizeBytes: 0, externalUrl: link };
  }

  if (!bucket) throw new AcademyError('Armazenamento de arquivos indisponível.', 503);
  if (file.size > maxFileSize) throw new AcademyError('O arquivo deve ter até 40 MB.', 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = new TextDecoder().decode(bytes.subarray(0, 5)) === '%PDF-';
  if (!pdf && !videoType.test(file.type)) throw new AcademyError('Envie um PDF ou vídeo válido.');
  const mimeType = pdf ? 'application/pdf' : file.type;
  const objectKey = `${prefix}/${crypto.randomUUID()}`;
  await bucket.put(objectKey, bytes, { httpMetadata: { contentType: mimeType }, customMetadata: { name: file.name.slice(0, 180) } });
  return { kind: pdf ? 'pdf' : 'video', objectKey, mimeType, sizeBytes: file.size, externalUrl: link || null };
}

export async function materialResponse(row: Record<string, unknown>, bucket: R2Bucket | undefined, request: Request) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  if (row.external_url) {
    const target = String(row.external_url);
    const url = /^\/materials\/[a-z0-9][a-z0-9._-]*$/i.test(target) ? new URL(target, request.url) : httpsUrl(target);
    if (!url) throw new AcademyError('Link do material indisponível.', 404);
    headers.set('Location', url.href);
    return new Response(null, { status: 302, headers });
  }
  if (!row.object_key) throw new AcademyError('Arquivo indisponível.', 404);
  if (!bucket) throw new AcademyError('Armazenamento de arquivos indisponível.', 503);
  const range = row.kind === 'pdf' && /^bytes=(\d+)-(\d+)$/.exec(request.headers.get('Range') || '');
  const offset = range ? Number(range[1]) : 0;
  const end = range ? Number(range[2]) : 0;
  const total = Number(row.size_bytes);
  const partial = Boolean(range && Number.isSafeInteger(end) && end >= offset && total > 0);
  if (partial && offset >= total) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
  const length = partial ? Math.min(end + 1, total) - offset : 0;
  const file = await bucket.get(String(row.object_key), partial ? { range: { offset, length } } : undefined);
  if (!file) throw new AcademyError('Arquivo não encontrado.', 404);
  const title = String(row.title || 'material').toWellFormed().replace(/[\r\n"\\]/g, '_');
  const storedType = String(row.mime_type || '');
  headers.set('Content-Type', row.kind === 'pdf' ? 'application/pdf' : videoType.test(storedType) ? storedType : 'application/octet-stream');
  headers.set('Content-Disposition', `inline; filename="${title.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(title)}`);
  if (row.kind === 'pdf' && total > 0) headers.set('Accept-Ranges', 'bytes');
  if (partial) {
    headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${total}`);
    headers.set('Content-Length', String(length));
  } else if (total > 0) headers.set('Content-Length', String(total));
  return new Response(file.body, { headers, status: partial ? 206 : 200 });
}

export async function deleteCourseMaterial(db: D1Database, bucket: R2Bucket | undefined, materialId: string, material: Record<string, unknown>) {
  const removed = await db.prepare('DELETE FROM academy_materials WHERE id=?').bind(materialId).run();
  const objectKey = typeof material.object_key === 'string' ? material.object_key : '';
  // Template uploads and imported PDFs use a shared storage key across classes.
  if (!removed.meta.changes || !bucket || !objectKey.startsWith(`academy/${material.course_id}/`)) return;
  const shared = await db.prepare(`SELECT object_key FROM academy_materials WHERE object_key=?
    UNION ALL SELECT object_key FROM academy_template_materials WHERE object_key=? LIMIT 1`).bind(objectKey, objectKey).first();
  if (!shared) await bucket.delete(objectKey);
}

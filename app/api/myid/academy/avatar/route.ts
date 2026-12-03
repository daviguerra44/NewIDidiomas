import { academyBindings, AcademyError, academyJson, assertAcademyOrigin, requireAcademyUser } from '../../../../academy/index';

export const dynamic = 'force-dynamic';
const maxBytes = 2 * 1024 * 1024;

function imageType(bytes: Uint8Array): string | null {
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)) return 'image/png';
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
  const ascii = new TextDecoder();
  if (ascii.decode(bytes.subarray(0, 4)) === 'RIFF' && ascii.decode(bytes.subarray(8, 12)) === 'WEBP') return 'image/webp';
  return null;
}

function errorResponse(error: unknown) {
  return error instanceof AcademyError
    ? academyJson({ error: error.message }, error.status)
    : academyJson({ error: 'Não foi possível acessar a foto do perfil.' }, 500);
}

export async function GET(request: Request) {
  try {
    const user = await requireAcademyUser(request), { bucket } = academyBindings();
    if (!bucket) throw new AcademyError('Armazenamento de fotos indisponível.', 503);
    const photo = await bucket.get('academy/avatars/' + user.id);
    if (!photo) throw new AcademyError('Foto não encontrada.', 404);
    return new Response(photo.body, { headers: {
      'Content-Type': photo.httpMetadata?.contentType || 'application/octet-stream',
      'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    assertAcademyOrigin(request);
    const user = await requireAcademyUser(request), { db, bucket } = academyBindings();
    if (!bucket) throw new AcademyError('Armazenamento de fotos indisponível.', 503);
    if (Number(request.headers.get('Content-Length')) > maxBytes + 65536) throw new AcademyError('A foto deve ter até 2 MB.', 413);
    if (!request.headers.get('Content-Type')?.startsWith('multipart/form-data')) throw new AcademyError('Selecione um arquivo de imagem.');
    const form = await request.formData(), file = form.get('avatar');
    if (!(file instanceof File) || !file.size) throw new AcademyError('Selecione um arquivo de imagem.');
    if (file.size > maxBytes) throw new AcademyError('A foto deve ter até 2 MB.', 413);
    const bytes = new Uint8Array(await file.arrayBuffer()), contentType = imageType(bytes);
    if (!contentType || contentType !== file.type) throw new AcademyError('Envie um arquivo JPG, PNG ou WebP válido.');
    await bucket.put('academy/avatars/' + user.id, bytes, { httpMetadata: { contentType } });
    const avatar = '/api/myid/academy/avatar?v=' + crypto.randomUUID();
    await db.prepare('UPDATE academy_users SET avatar_url=? WHERE id=?').bind(avatar, user.id).run();
    return academyJson({ avatar });
  } catch (error) { return errorResponse(error); }
}

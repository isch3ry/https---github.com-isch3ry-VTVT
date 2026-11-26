import { withDatabase, sessionValid } from '../../../lib/admin-db.mjs';
import { findCommonsPhotos } from '../../../lib/commons-photos.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request) {
  try {
    if (!withDatabase((db) => sessionValid(db, request))) return Response.json({ error: 'Войдите как администратор.' }, { status: 401 });
    const query = new URL(request.url).searchParams.get('q')?.trim();
    if (!query || query.length > 160) return Response.json({ error: 'Укажите название модели до 160 символов.' }, { status: 400 });
    return Response.json({ photos: await findCommonsPhotos(query) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Photo search:', error);
    return Response.json({ error: 'Не удалось получить фото. Попробуйте позже или загрузите файл.' }, { status: 502 });
  }
}

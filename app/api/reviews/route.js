import { withReviews, listReviews, insertReviews } from '../../../lib/reviews-db.mjs';
import { sameOrigin } from '../../../lib/admin-db.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const reply = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
export function GET() {
  try { return withReviews((db) => reply(listReviews(db))); }
  catch (error) { console.error(error); return reply({ error: 'Не удалось загрузить отзывы.' }, 500); }
}
export async function POST(request) {
  if (!sameOrigin(request)) return reply({ error: 'Запрос должен поступать с сайта.' }, 403);
  const text = await request.text();
  if (Buffer.byteLength(text) > 1500000) return reply({ error: 'Слишком большой запрос.' }, 413);
  let body;
  try { body = JSON.parse(text); } catch { return reply({ error: 'Некорректный запрос.' }, 400); }
  try { return withReviews((db) => reply(insertReviews(db, body?.reviews))); }
  catch (error) { return reply({ error: error.message || 'Не удалось сохранить отзыв.' }, 400); }
}

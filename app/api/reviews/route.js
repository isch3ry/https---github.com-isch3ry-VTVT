import { withUsers, currentUser } from '../../../lib/user-accounts.mjs';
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
  try {
    if (body?.accountReview === true) {
      return withUsers((db) => {
        const user = currentUser(db, request);
        if (!user) return reply({ error: 'Войдите в аккаунт для публикации от своего имени.' }, 401);
        if (!Array.isArray(body.reviews) || body.reviews.length !== 1) return reply({ error: 'Отправьте один отзыв.' }, 400);
        const review = { ...body.reviews[0], author: user.name };
        return withReviews((reviewsDb) => reply(insertReviews(reviewsDb, [review], user)));
      });
    }
    return withReviews((db) => reply(insertReviews(db, body?.reviews)));
  }
  catch (error) { return reply({ error: error.message || 'Не удалось сохранить отзыв.' }, 400); }
}

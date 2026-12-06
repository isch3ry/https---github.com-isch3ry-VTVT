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

export async function PATCH(request) {
 if (!sameOrigin(request)) return reply({error:'Запрос должен поступать с сайта.'},403);
 let body;
 try {
  const text=await request.text();
  if(Buffer.byteLength(text)>8192)return reply({error:'Слишком большой запрос.'},413);
  body=JSON.parse(text);
 } catch { return reply({error:'Некорректный запрос.'},400); }
 if (!body || typeof body !== 'object' || typeof body.id !== 'string' || !body.id || body.id.length > 200) {
  return reply({error:'Укажите корректный отзыв.'},400);
 }
 try { return withUsers((db)=>{
  const user=currentUser(db,request);
  if(!user)return reply({error:'Войдите в аккаунт.'},401);
  const review=db.prepare('SELECT * FROM reviews WHERE id=? AND deleted_at IS NULL').get(body?.id || '');
  if(!review)return reply({error:'Отзыв не найден.'},404);
  if(review.user_id!==user.id)return reply({error:'Можно изменять только свой отзыв.'},403);
  if(body.action==='delete')db.prepare('UPDATE reviews SET deleted_at=?,updated_at=? WHERE id=?').run(new Date().toISOString(),new Date().toISOString(),review.id);
  else if(body.action==='edit'){
   const message=typeof body.message==='string'?body.message.trim():'';
   if(!message||message.length>1000||!Number.isInteger(body.rating)||body.rating<1||body.rating>5)return reply({error:'Проверьте текст и оценку.'},400);
   db.prepare('UPDATE reviews SET message=?,rating=?,author_name=?,updated_at=? WHERE id=?').run(message,body.rating,user.name,new Date().toISOString(),review.id);
  } else return reply({error:'Неизвестное действие.'},400);
  return reply(listReviews(db));
 }); } catch(error) {
  console.error(error);
  return reply({error:'Не удалось изменить отзыв. Повторите позже.'},500);
 }
}

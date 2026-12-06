import { resolveProductId } from '../../../lib/db-data.mjs';
import { withUsers, currentUser, accountState, authenticateUser, authCookie, logOutUser } from '../../../lib/user-accounts.mjs';
import { sameOrigin } from '../../../lib/admin-db.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const reply = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
export function GET(request) {
  try { return withUsers((db) => reply(accountState(db, request))); }
  catch (error) { console.error(error); return reply({ error: 'Не удалось загрузить аккаунт.' }, 500); }
}
export async function POST(request) {
  if (!sameOrigin(request)) return reply({ error: 'Запрос должен поступать с сайта.' }, 403);
  const text = await request.text();
  if (Buffer.byteLength(text) > 262144) return reply({ error: 'Слишком большой запрос.' }, 413);
  let body;
  try { body = JSON.parse(text); } catch { return reply({ error: 'Некорректный запрос.' }, 400); }
  if (!body || typeof body !== 'object') return reply({ error: 'Некорректный запрос.' }, 400);
  try {
    return withUsers((db) => {
      if (['login', 'register'].includes(body.action)) {
        const result = authenticateUser(db, body);
        if (result.error) return reply({ error: result.error }, result.status);
        const response = reply({ ok: true });
        response.headers.set('Set-Cookie', authCookie(result.token, request));
        return response;
      }
      if (body.action === 'logout') {
        logOutUser(db, request);
        const response = reply({ ok: true });
        response.headers.set('Set-Cookie', authCookie('', request, true));
        return response;
      }
      const user = currentUser(db, request);
      if (!user) return reply({ error: 'Войдите в аккаунт.' }, 401);
      if (body.action === 'profile') {
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        if (!name || name.length > 40) return reply({ error: 'Укажите имя до 40 символов.' }, 400);
        db.prepare('UPDATE users SET name=? WHERE id=?').run(name, user.id);
        return reply(accountState(db, request));
      }
      if (body.action === 'favorite') {
        if (typeof body.productId !== 'string' || typeof body.favorite !== 'boolean') return reply({ error: 'Некорректное устройство.' }, 400);
        const productId = resolveProductId(db, body.productId);
        if (!productId || !db.prepare('SELECT id FROM products WHERE id=? AND deleted_at IS NULL').get(productId)) return reply({ error: 'Товар не найден.' }, 404);
        if (body.favorite) db.prepare('INSERT OR IGNORE INTO user_favorites VALUES (?,?)').run(user.id, productId);
        else db.prepare('DELETE FROM user_favorites WHERE user_id=? AND product_id=?').run(user.id, productId);
        return reply(accountState(db, request));
      }
      if (body.action === 'import-favorites') {
        if (!Array.isArray(body.productIds) || body.productIds.length > 500 ||
            !body.productIds.every((id) => typeof id === 'string' && id.length <= 400)) {
          return reply({ error: 'Некорректный список избранного.' }, 400);
        }
        db.exec('BEGIN IMMEDIATE');
        try {
          for (const value of new Set(body.productIds)) {
            const id = resolveProductId(db, value);
            if (id && db.prepare('SELECT id FROM products WHERE id=? AND deleted_at IS NULL').get(id)) {
              db.prepare('INSERT OR IGNORE INTO user_favorites VALUES (?,?)').run(user.id, id);
            }
          }
          db.exec('COMMIT');
        } catch (error) { db.exec('ROLLBACK'); throw error; }
        return reply(accountState(db, request));
      }
      return reply({ error: 'Неизвестное действие.' }, 400);
    });
  } catch (error) { console.error(error); return reply({ error: 'Не удалось выполнить действие. Повторите позже.' }, 500); }
}

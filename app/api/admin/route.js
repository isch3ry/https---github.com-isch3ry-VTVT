import { getCatalog } from '../../../lib/catalog-db.mjs';
import { withReviews, listReviews } from '../../../lib/reviews-db.mjs';
import { sessionValid, sameOrigin, signIn, signOut, validateProduct } from '../../../lib/admin-db.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const reply = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
export function GET(request) {
  try {
    return withReviews((db) => reply({
      authenticated: Boolean(sessionValid(db, request)),
      configured: Boolean(db.prepare('SELECT id FROM administrator WHERE id=1').get()),
      categories: db.prepare('SELECT name FROM categories ORDER BY rowid').all().map((c) => c.name),
    }));
  } catch (error) { console.error(error); return reply({ error: 'База временно недоступна.' }, 500); }
}
export async function POST(request) {
  if (!sameOrigin(request)) return reply({ error: 'Запрос должен поступать с сайта.' }, 403);
  const raw = await request.text();
  if (Buffer.byteLength(raw) > 15000000) return reply({ error: 'Слишком большой запрос.' }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return reply({ error: 'Некорректный JSON.' }, 400); }
  if (!body || typeof body !== 'object') return reply({ error: 'Некорректный запрос.' }, 400);
  try {
    return withReviews((db) => {
      if (body.action === 'login') {
        if (typeof body.password !== 'string' || body.password.length > 128) return reply({ error: 'Укажите пароль до 128 символов.' }, 400);
        const result = signIn(db, body.password, body.setup === true, request);
        if (result.error) return reply({ error: result.error }, result.status);
        const response = reply({ ok: true });
        response.headers.append('Set-Cookie', 'gc_session=' + result.token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800' + (new URL(request.url).protocol === 'https:' ? '; Secure' : ''));
        return response;
      }
      if (!sessionValid(db, request)) return reply({ error: 'Войдите как администратор.' }, 401);
      if (body.action === 'logout') {
        signOut(db, request);
        const response = reply({ ok: true });
        response.headers.append('Set-Cookie', 'gc_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');
        return response;
      }
      if (body.action === 'review') {
        if (typeof body.id !== 'string' || typeof body.deleted !== 'boolean') return reply({ error: 'Укажите отзыв.' }, 400);
        const result = db.prepare('UPDATE reviews SET deleted=? WHERE id=?').run(body.deleted ? 1 : 0, body.id);
        if (!result.changes) return reply({ error: 'Отзыв не найден.' }, 404);
        return reply({ ok: true, reviews: listReviews(db) });
      }
      if (body.action === 'category') {
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        if (!name || name.length > 60) return reply({ error: 'Название категории должно содержать от 1 до 60 символов.' }, 400);
        const existing = db.prepare('SELECT name FROM categories').all();
        if (existing.some((c) => c.name.toLocaleLowerCase('ru') === name.toLocaleLowerCase('ru'))) return reply({ error: 'Такая категория уже есть.' }, 409);
        db.prepare('INSERT INTO categories (name) VALUES (?)').run(name);
        return reply({ ok: true, categories: [...existing.map((c) => c.name), name] });
      }
      if (body.action === 'delete') {
        if (typeof body.id !== 'string') return reply({ error: 'Укажите товар.' }, 400);
        db.prepare('DELETE FROM products WHERE id=?').run(body.id);
        return reply({ ok: true });
      }
      if (body.action === 'save' || body.action === 'import') {
        const inputs = body.action === 'save' ? [body.product] : body.products;
        if (!Array.isArray(inputs) || inputs.length > 500) return reply({ error: 'Можно импортировать до 500 товаров.' }, 400);
        let products;
        try { products = inputs.map(validateProduct); } catch (error) { return reply({ error: error.message }, 400); }
        if (new Set(products.map((p) => p.id)).size !== products.length) return reply({ error: 'Повторяются идентификаторы товаров.' }, 400);
        db.exec('BEGIN IMMEDIATE');
        try {
          for (const product of products) {
            if (body.action === 'save') {
              if (!db.prepare('SELECT name FROM categories WHERE name=?').get(product.category)) throw new Error('Сначала создайте категорию.');
            } else db.prepare('INSERT OR IGNORE INTO categories (name) VALUES (?)').run(product.category);
            const normalize = (value) => value.trim().toLocaleLowerCase('ru');
            const duplicate = db.prepare('SELECT data FROM products WHERE id<>?').all(product.id).some((row) => {
              const existing = JSON.parse(row.data);
              return normalize(existing.name) === normalize(product.name) &&
                normalize(existing.brand) === normalize(product.brand) &&
                normalize(existing.category) === normalize(product.category);
            });
            if (duplicate) throw new Error('Товар с таким названием и брендом уже существует в этой категории.');
            db.prepare('INSERT INTO products (id,data) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(product.id, JSON.stringify(product));
          }
          db.exec('COMMIT');
        } catch (error) { db.exec('ROLLBACK'); return reply({ error: error.message }, 409); }
        return reply({ ok: true, products: getCatalog() });
      }
      return reply({ error: 'Неизвестное действие.' }, 400);
    });
  } catch (error) { console.error(error); return reply({ error: 'Не удалось выполнить операцию с базой.' }, 500); }
}


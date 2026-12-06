import { insertReviews } from '../../../lib/reviews-db.mjs';
import { withDatabase } from '../../../lib/database.mjs';
import { readProducts, readReviews, ensureCategory, saveProductRow, resolveProductId, syncCategorySpecifications, transaction } from '../../../lib/db-data.mjs';
import { sessionValid, sameOrigin, signIn, signOut, validateProduct } from '../../../lib/admin-db.mjs';
import { specificationProfiles } from '../../../lib/product-specs.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const reply = (data, status = 200) => Response.json(data, {
  status,
  headers: {
    'Cache-Control': 'no-store'
  }
});
export function GET(request) {
  try {
    return withDatabase(db => {
      const authenticated = Boolean(sessionValid(db, request));
      const categories = db.prepare('SELECT * FROM categories ORDER BY id').all();
      const state = {
        authenticated,
        configured: Boolean(db.prepare('SELECT id FROM administrator WHERE id=1').get()),
        categories: categories.map(c => c.name),
        categoryProfiles: Object.fromEntries(categories.map(c => [c.name, c.spec_profile]))
      };
      if (authenticated) {
        state.categoryDetails = categories;
        state.deletedProducts = readProducts(db, {
          deleted: true
        });
        state.deletedReviews = readReviews(db, true);
        if (new URL(request.url).searchParams.get('database') === '1') {
          state.database = {
            integrity: db.prepare('PRAGMA integrity_check').get().integrity_check,
            foreignKeyErrors: db.prepare('PRAGMA foreign_key_check').all().length,
            tables: ['products', 'brands', 'categories', 'specifications', 'category_specifications', 'product_specifications', 'product_images', 'product_videos', 'reviews', 'users', 'user_favorites', 'user_sessions', 'product_urls', 'product_aliases'].map(name => ({
              name,
              count: db.prepare('SELECT COUNT(*) count FROM ' + name).get().count,
              columns: db.prepare('PRAGMA table_info(' + name + ')').all().map(c => ({
                name: c.name,
                type: c.type,
                primary: Boolean(c.pk)
              })),
              relations: db.prepare('PRAGMA foreign_key_list(' + name + ')').all().map(f => ({
                column: f.from,
                table: f.table,
                to: f.to
              }))
            }))
          };
        }
      }
      return reply(state);
    });
  } catch (error) {
    console.error(error);
    return reply({
      error: 'Не удалось открыть базу данных.'
    }, 500);
  }
}
export async function POST(request) {
  if (!sameOrigin(request)) return reply({
    error: 'Запрос должен поступать с сайта.'
  }, 403);
  const raw = await request.text();
  if (Buffer.byteLength(raw) > 15000000) return reply({
    error: 'Слишком большой запрос.'
  }, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply({
      error: 'Некорректный JSON.'
    }, 400);
  }
  if (!body || typeof body !== 'object') return reply({
    error: 'Некорректный запрос.'
  }, 400);
  try {
    return withDatabase(db => {
      if (body.action === 'login') {
        if (typeof body.password !== 'string' || body.password.length > 128) return reply({
          error: 'Укажите пароль до 128 символов.'
        }, 400);
        const result = signIn(db, body.password, body.setup === true, request);
        if (result.error) return reply({
          error: result.error
        }, result.status);
        const response = reply({
          ok: true
        });
        response.headers.set('Set-Cookie', 'gc_session=' + result.token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800' + (new URL(request.url).protocol === 'https:' ? '; Secure' : ''));
        return response;
      }
      if (!sessionValid(db, request)) return reply({
        error: 'Войдите как администратор.'
      }, 401);
      if (body.action === 'logout') {
        signOut(db, request);
        const response = reply({
          ok: true
        });
        response.headers.set('Set-Cookie', 'gc_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');
        return response;
      }
      if (body.action === 'review') {
        if (typeof body.id !== 'string' || typeof body.deleted !== 'boolean') return reply({
          error: 'Укажите отзыв.'
        }, 400);
        const changed = db.prepare('UPDATE reviews SET deleted_at=? WHERE id=?').run(body.deleted ? new Date().toISOString() : null, body.id);
        if (!changed.changes) return reply({
          error: 'Отзыв не найден.'
        }, 404);
        return reply({
          ok: true,
          reviews: readReviews(db)
        });
      }
      if (body.action === 'category' || body.action === 'category-update') {
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        const profile = body.profile || 'general';
        if (!name || name.length > 60 || !specificationProfiles.some(([key]) => key === profile)) return reply({
          error: 'Проверьте название и тип характеристик категории.'
        }, 400);
        const duplicate = db.prepare('SELECT id FROM categories WHERE name_key=?').get(name.toLocaleLowerCase('ru'));
        if (duplicate && (body.action === 'category' || duplicate.id !== body.id)) return reply({
          error: 'Такая категория уже есть.'
        }, 409);
        transaction(db, () => {
          if (body.action === 'category') ensureCategory(db, name, profile);else {
            const category = db.prepare('SELECT * FROM categories WHERE id=?').get(body.id);
            if (!category) throw new Error('Категория не найдена.');
            db.prepare('UPDATE categories SET name=?,name_key=?,spec_profile=? WHERE id=?').run(name, name.toLocaleLowerCase('ru'), profile, body.id);
            syncCategorySpecifications(db, {
              ...category,
              name,
              spec_profile: profile
            });
          }
        });
        return reply({
          ok: true,
          categories: db.prepare('SELECT name FROM categories ORDER BY id').all().map(c => c.name)
        });
      }
      if (body.action === 'category-delete') {
        if (db.prepare('SELECT id FROM products WHERE category_id=?').get(body.id)) return reply({
          error: 'Категория используется товарами, включая корзину. Перенесите товары в другую категорию.'
        }, 409);
        db.prepare('DELETE FROM categories WHERE id=?').run(body.id);
        return reply({
          ok: true
        });
      }
      if (body.action === 'delete' || body.action === 'restore') {
        const id = resolveProductId(db, body.id);
        if (!id) return reply({
          error: 'Товар не найден.'
        }, 404);
        db.prepare('UPDATE products SET deleted_at=?,updated_at=? WHERE id=?').run(body.action === 'delete' ? new Date().toISOString() : null, new Date().toISOString(), id);
        return reply({
          ok: true,
          products: readProducts(db)
        });
      }
      if (body.action === 'save' || body.action === 'import') {
        const inputs = body.action === 'save' ? [body.product] : body.products;
        if (!Array.isArray(inputs) || inputs.length > 500) return reply({
          error: 'Можно импортировать до 500 товаров.'
        }, 400);
        let products;
        try {
          products = inputs.map(validateProduct);
        } catch (error) {
          return reply({
            error: error.message
          }, 400);
        }
        if (new Set(products.map(p => p.id)).size !== products.length) return reply({
          error: 'Повторяются идентификаторы товаров.'
        }, 400);
        const resolved = new Set();
        transaction(db, () => {
          if (body.action === 'import' && Array.isArray(body.categories)) {
            for (const category of body.categories) {
              if (!category || typeof category.name !== 'string' || !category.name.trim() || category.name.length > 60 || !specificationProfiles.some(([key]) => key === category.spec_profile)) throw new Error('Некорректная категория в резервной копии.');
              ensureCategory(db, category.name, category.spec_profile);
            }
          }
          for (const product of products) {
            if (body.action === 'import' && !resolveProductId(db, product.id)) {
              const existing = resolveProductId(db, JSON.stringify([product.category, product.brand, product.name]));
              if (existing) {
                product.legacyIds = [product.id];
                product.id = existing;
              }
            }
            const id = resolveProductId(db, product.id) || product.id;
            if (resolved.has(id)) throw new Error('Один товар указан несколько раз.');
            resolved.add(id);
            if (body.action === 'save' && !db.prepare('SELECT id FROM categories WHERE name_key=?').get(product.category.toLocaleLowerCase('ru'))) throw new Error('Сначала создайте категорию.');
            saveProductRow(db, product);
          }
          if (body.action === 'import' && body.reviews) insertReviews(db, body.reviews, null, false);
        });
        return reply({
          ok: true,
          products: readProducts(db),
          reviews: readReviews(db)
        });
      }
      return reply({
        error: 'Неизвестное действие.'
      }, 400);
    });
  } catch (error) {
    console.error(error);
    return reply({
      error: error.message || 'Не удалось выполнить действие.'
    }, 409);
  }
}

import { youtubeVideoUrl, publicHttpsUrl } from './product-media.mjs';
import { allSpecifications } from './product-specs.mjs';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { getCatalog } from './catalog-db.mjs';

export function withDatabase(action) {
  getCatalog();
  const db = new DatabaseSync(join(process.cwd(), 'data/gadgetcompare.sqlite'), { timeout: 5000 });
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS categories (name TEXT PRIMARY KEY COLLATE NOCASE);
      CREATE TABLE IF NOT EXISTS administrator (id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT NOT NULL, hash TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS login_limit (id INTEGER PRIMARY KEY CHECK(id=1), attempts INTEGER NOT NULL, started INTEGER NOT NULL);
      INSERT OR IGNORE INTO categories (name) SELECT json_extract(data, '$.category') FROM products;
    `);
    return action(db);
  } finally { db.close(); }
}
const digest = (token) => createHash('sha256').update(token).digest('hex');
export function sessionValid(db, request) {
  const token = request.headers.get('cookie')?.split(';').map((c) => c.trim()).find((c) => c.startsWith('gc_session='))?.slice(11);
  return token && db.prepare('SELECT token FROM sessions WHERE token=? AND expires>?').get(digest(token), Date.now());
}
export function sameOrigin(request) {
  return request.headers.get('origin') === new URL(request.url).origin;
}
export function signIn(db, password, setup, request) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const now = Date.now();
    const limit = db.prepare('SELECT * FROM login_limit WHERE id=1').get();
    if (limit && now - limit.started < 60000 && limit.attempts >= 5) {
      db.exec('COMMIT'); return { error: 'Слишком много попыток. Подождите минуту.', status: 429 };
    }
    const admin = db.prepare('SELECT * FROM administrator WHERE id=1').get();
    if (!admin) {
      if (!setup || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(request.url).hostname)) {
        db.exec('COMMIT'); return { error: 'Создайте пароль администратора на localhost.', status: 403 };
      }
      if (password.length < 12 || password.length > 128) {
        db.exec('COMMIT'); return { error: 'Пароль должен содержать от 12 до 128 символов.', status: 400 };
      }
      const salt = randomBytes(16).toString('hex');
      db.prepare('INSERT INTO administrator VALUES (1,?,?)').run(salt, scryptSync(password, salt, 64).toString('hex'));
    } else if (setup || !timingSafeEqual(Buffer.from(admin.hash, 'hex'), scryptSync(password, admin.salt, 64))) {
      const started = limit && now - limit.started < 60000 ? limit.started : now;
      const attempts = started === limit?.started ? limit.attempts + 1 : 1;
      db.prepare('INSERT OR REPLACE INTO login_limit VALUES (1,?,?)').run(attempts, started);
      db.exec('COMMIT'); return { error: 'Неверный пароль.', status: 401 };
    }
    db.prepare('DELETE FROM login_limit').run();
    db.prepare('DELETE FROM sessions WHERE expires<=?').run(now);
    const token = randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions VALUES (?,?)').run(digest(token), now + 28800000);
    db.exec('COMMIT');
    return { token };
  } catch (error) { db.exec('ROLLBACK'); throw error; }
}
export function signOut(db, request) {
  const token = request.headers.get('cookie')?.split(';').map((c) => c.trim()).find((c) => c.startsWith('gc_session='))?.slice(11);
  if (token) db.prepare('DELETE FROM sessions WHERE token=?').run(digest(token));
}
export function validateProduct(input) {
  if (!input || typeof input !== 'object') throw new Error('Некорректный товар.');
  const product = {};
  for (const [key, limit] of [['id',400],['name',100],['brand',100],['category',60],['processor',100],['battery',100],['details',2000],['os',100],['gpu',100],['connection',100],['noiseCancellation',100],['imageAuthor',4000],['imageLicense',200]]) {
    if (input[key] != null && typeof input[key] !== 'string') throw new Error('Некорректное поле товара.');
    product[key] = (input[key] || '').trim();
    if (product[key].length > limit) throw new Error('Слишком длинное поле товара.');
  }
  if (!product.id || !product.name || !product.brand || !product.category) throw new Error('Заполните название, бренд и категорию.');
  if (!Number.isSafeInteger(input.price) || input.price < 0 || input.price > 1e10) throw new Error('Проверьте цену.');
  product.price = input.price;
  for (const field of allSpecifications) {
    if (field.type !== 'number') continue;
    const value = input[field.key];
    if (value == null || value === '') { product[field.key] = null; continue; }
    if (!Number.isFinite(value) || value < field.min || value > 1e10 ||
        (field.step === 1 && !Number.isSafeInteger(value))) throw new Error('Проверьте поле «' + field.label + '».');
    product[field.key] = value;
  }
  product.image = input.image || '';
  if (typeof product.image !== 'string' || product.image.length > 1000000 || (product.image && !/^(https?:\/\/|data:image\/(png|jpeg|webp|gif);base64,)/i.test(product.image))) throw new Error('Некорректная фотография.');
  if (input.videoUrl != null && typeof input.videoUrl !== 'string') throw new Error('Некорректная ссылка на видео.');
  product.videoUrl = youtubeVideoUrl(input.videoUrl || '');
  if (product.videoUrl === null) throw new Error('Укажите ссылку на видео YouTube.');
  for (const key of ['imageSource', 'imageLicenseUrl']) {
    if (input[key] != null && (typeof input[key] !== 'string' || input[key].length > 2000)) throw new Error('Некорректный источник фото.');
    product[key] = input[key] ? publicHttpsUrl(input[key]) : '';
    if (input[key] && !product[key]) throw new Error('Источник фото должен использовать https.');
  }
  return product;
}

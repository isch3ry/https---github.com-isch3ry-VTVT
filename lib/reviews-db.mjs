import { createHash } from 'node:crypto';
import { withDatabase } from './admin-db.mjs';

export function withReviews(action) {
  return withDatabase((db) => {
    db.exec(`CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL CHECK(json_valid(data)),
      deleted INTEGER NOT NULL DEFAULT 0
    )`);
    return action(db);
  });
}

export function listReviews(db) {
  return db.prepare('SELECT data FROM reviews WHERE deleted=0 ORDER BY rowid').all().map((row) => JSON.parse(row.data));
}

export function insertReviews(db, input, owner = null) {
  if (!Array.isArray(input) || input.length > 500) throw new Error('Можно перенести до 500 отзывов за один запрос.');
  const products = db.prepare('SELECT id,data FROM products').all();
  const normalized = input.map((value) => {
    if (!value || typeof value !== 'object' || typeof value.device !== 'string' ||
        typeof value.author !== 'string' || typeof value.message !== 'string' ||
        !Number.isInteger(value.rating) || value.rating < 1 || value.rating > 5) throw new Error('Проверьте данные отзыва.');
    const author = value.author.trim();
    const message = value.message.trim();
    if (!author || author.length > 40 || !message || message.length > 1000) throw new Error('Укажите имя до 40 символов и отзыв до 1000 символов.');
    const match = products.find((row) => {
      const p = JSON.parse(row.data);
      return row.id === value.device || JSON.stringify([p.category,p.brand,p.name]) === value.device;
    });
    // Удалённый товар может оставаться в старой резервной копии отзывов.
    const device = match?.id || value.device;
    if (device.length > 400) throw new Error('Некорректное устройство.');
    const id = typeof value.id === 'string' && value.id.length <= 200 && value.id
      ? value.id
      : createHash('sha256').update(JSON.stringify([value.device,author,message,value.rating,value.createdAt || null])).digest('hex');
    const createdAt = typeof value.createdAt === 'string' && Number.isFinite(Date.parse(value.createdAt))
      ? new Date(value.createdAt).toISOString() : new Date().toISOString();
    return { id, device, author, message, rating: value.rating, createdAt, ...(owner ? { userId: owner.id } : {}) };
  });
  db.exec('BEGIN IMMEDIATE');
  try {
    const insert = db.prepare('INSERT INTO reviews (id,data) VALUES (?,?) ON CONFLICT(id) DO NOTHING');
    for (const review of normalized) insert.run(review.id, JSON.stringify(review));
    db.exec('COMMIT');
  } catch (error) { db.exec('ROLLBACK'); throw error; }
  return listReviews(db);
}

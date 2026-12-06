import { createHash } from 'node:crypto';
import { withDatabase } from './database.mjs';
import { resolveProductId, readReviews, transaction } from './db-data.mjs';
export const withReviews = withDatabase;
export const listReviews = readReviews;
export function insertReviews(db, input, owner = null, transactional = true) {
  if (!Array.isArray(input) || input.length > 500) throw new Error('Можно перенести до 500 отзывов за запрос.');
  const reviews = input.map(value => {
    if (!value || typeof value.device !== 'string' || typeof value.author !== 'string' || typeof value.message !== 'string' || !Number.isInteger(value.rating) || value.rating < 1 || value.rating > 5) throw new Error('Проверьте данные отзыва.');
    const author = value.author.trim();
    const message = value.message.trim();
    if (!author || author.length > 40 || !message || message.length > 1000) throw new Error('Имя до 40 символов, текст отзыва до 1000 символов.');
    const id = typeof value.id === 'string' && value.id && value.id.length <= 200 ? value.id : createHash('sha256').update(JSON.stringify([value.device, author, message, value.rating, value.createdAt || null])).digest('hex');
    if (db.prepare('SELECT id FROM reviews WHERE id=?').get(id)) return null;
    const productId = resolveProductId(db, value.device);
    if (!productId || !db.prepare('SELECT id FROM products WHERE id=? AND deleted_at IS NULL').get(productId)) throw new Error('Устройство не найдено в каталоге.');
    const date = typeof value.createdAt === 'string' && Number.isFinite(Date.parse(value.createdAt)) ? new Date(value.createdAt).toISOString() : new Date().toISOString();
    return {
      id,
      productId,
      author,
      message,
      rating: value.rating,
      date,
      userId: owner?.id || null
    };
  }).filter(Boolean);
  const write = () => {
    const insert = db.prepare('INSERT INTO reviews(id,product_id,user_id,author_name,rating,message,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING');
    for (const review of reviews) insert.run(review.id, review.productId, review.userId, review.author, review.rating, review.message, review.date, review.date);
  };
  if (transactional) transaction(db, write);else write();
  return readReviews(db);
}

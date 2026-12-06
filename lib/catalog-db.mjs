import { withDatabase } from './database.mjs';
import { readProducts } from './db-data.mjs';
export function getCatalog() {
  return withDatabase(db => readProducts(db));
}
export function getProductByPath(category, slug) {
  return withDatabase(db => {
    const route = db.prepare('SELECT product_id FROM product_urls WHERE category_slug=? AND product_slug=?').get(category, slug);
    return route ? readProducts(db).find(p => p.id === route.product_id) || null : null;
  });
}

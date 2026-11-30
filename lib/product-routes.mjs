import { createHash } from 'node:crypto';
import { categoryPath, slugify } from './product-paths.mjs';

export function attachProductRoutes(database) {
  database.exec(`CREATE TABLE IF NOT EXISTS product_urls (
    category_slug TEXT NOT NULL,
    product_slug TEXT NOT NULL,
    product_id TEXT NOT NULL,
    PRIMARY KEY(category_slug, product_slug),
    UNIQUE(product_id, category_slug)
  )`);
  const products = database.prepare('SELECT data FROM products ORDER BY rowid').all().map((row) => JSON.parse(row.data));
  const find = database.prepare('SELECT product_slug FROM product_urls WHERE product_id=? AND category_slug=?');
  const occupied = database.prepare('SELECT product_id FROM product_urls WHERE category_slug=? AND product_slug=?');
  const insert = database.prepare('INSERT INTO product_urls VALUES (?,?,?)');
  return products.map((product) => {
    const category = categoryPath(product.category);
    let route = find.get(product.id, category);
    if (!route) {
      const base = slugify(product.name) || 'device';
      const suffix = createHash('sha256').update(product.id).digest('hex').slice(0,8);
      let slug = base;
      let attempt = 0;
      while (occupied.get(category, slug)) {
        attempt += 1;
        slug = base + '-' + suffix + (attempt > 1 ? '-' + attempt : '');
      }
      insert.run(category, slug, product.id);
      route = { product_slug: slug };
    }
    return { ...product, urlCategory: category, slug: route.product_slug };
  });
}

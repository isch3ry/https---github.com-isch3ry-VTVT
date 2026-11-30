import { attachProductRoutes } from './product-routes.mjs';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function getCatalog() {
  const directory = join(process.cwd(), 'data');
  mkdirSync(directory, { recursive: true });
  const database = new DatabaseSync(join(directory, 'gadgetcompare.sqlite'), {
    timeout: 5000,
  });

  try {
    database.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        data TEXT NOT NULL CHECK(json_valid(data))
      );
      CREATE TABLE IF NOT EXISTS migrations (
        name TEXT PRIMARY KEY
      );
    `);

    let routedProducts;
    database.exec('BEGIN IMMEDIATE');
    try {
      const seeded = database.prepare(
        'SELECT name FROM migrations WHERE name = ?'
      ).get('initial-catalog');

      if (!seeded) {
        const products = JSON.parse(
          readFileSync(join(process.cwd(), 'gadgets.json'), 'utf8')
        );
        if (!Array.isArray(products)) throw new Error('Invalid seed catalog');

        const insert = database.prepare(
          'INSERT INTO products (id, data) VALUES (?, ?) ON CONFLICT(id) DO NOTHING'
        );
        for (const product of products) {
          if (!product || typeof product.name !== 'string' ||
              typeof product.brand !== 'string' || typeof product.category !== 'string') {
            throw new Error('Invalid seed product');
          }
          const id = product.id ||
            JSON.stringify([product.category, product.brand, product.name]);
          insert.run(id, JSON.stringify({ ...product, id }));
        }

        database.prepare('INSERT INTO migrations (name) VALUES (?)')
          .run('initial-catalog');
      }
      routedProducts = attachProductRoutes(database);
      database.exec('COMMIT');
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }

    return routedProducts;
  } finally {
    database.close();
  }
}

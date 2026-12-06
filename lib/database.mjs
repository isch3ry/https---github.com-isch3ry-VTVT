import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { ensureCategory, seedSpecifications, saveProductRow, resolveProductId, ensureProductRoute, syncCategorySpecifications, transaction } from './db-data.mjs';
const tables = ['products', 'categories', 'reviews', 'migrations', 'product_urls', 'users', 'user_sessions', 'user_favorites', 'user_login_limits', 'administrator', 'sessions', 'login_limit'];
function rows(db, name) {
  return db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(name) ? db.prepare('SELECT * FROM ' + name).all() : [];
}
function tableColumns(db, name) {
  return db.prepare('PRAGMA table_info(' + name + ')').all().map(column => column.name);
}
function copyRows(db, name, columns, values) {
  const insert = db.prepare('INSERT INTO ' + name + '(' + columns.join(',') + ') VALUES (' + columns.map(() => '?').join(',') + ')');
  for (const value of values) insert.run(...columns.map(column => value[column]));
}
function schema() {
  return readFileSync(join(process.cwd(), 'lib/schema.sql'), 'utf8').replace(/^﻿/, '');
}
function readSeed() {
  return JSON.parse(readFileSync(join(process.cwd(), 'gadgets.json'), 'utf8').replace(/^﻿/, ''));
}
function migrate(db, directory) {
  const legacy = tableColumns(db, 'products').includes('data');
  if (!legacy && tableColumns(db, 'products').length) return;
  if (legacy) {
    const backupDir = join(directory, 'backups');
    mkdirSync(backupDir, {
      recursive: true
    });
    const filename = join(backupDir, 'before-relational-' + Date.now() + '-' + randomUUID().slice(0, 8) + '.sqlite');
    db.exec("VACUUM INTO '" + filename.replace(/'/g, "''") + "'");
  }
  db.exec('PRAGMA foreign_keys=OFF');
  db.exec('BEGIN IMMEDIATE');
  try {
    // Another request may have finished migration while this connection waited.
    if (tableColumns(db, 'products').length && !tableColumns(db, 'products').includes('data')) {
      db.exec('COMMIT');
      return;
    }
    const snapshot = Object.fromEntries(tables.map(table => [table, rows(db, table)]));
    if (legacy) for (const table of tables) db.exec('DROP TABLE IF EXISTS ' + table);
    db.exec(schema());
    seedSpecifications(db);
    for (const category of snapshot.categories) ensureCategory(db, category.name);
    for (const table of ['users', 'administrator', 'login_limit', 'user_login_limits']) {
      const fields = {
        users: ['id', 'email', 'name', 'salt', 'hash', 'created_at'],
        administrator: ['id', 'salt', 'hash'],
        login_limit: ['id', 'attempts', 'started'],
        user_login_limits: ['key', 'attempts', 'started']
      }[table];
      copyRows(db, table, fields, snapshot[table]);
    }
    const products = legacy ? snapshot.products.map(row => ({
      ...JSON.parse(row.data),
      id: row.id
    })) : readSeed();
    for (const product of products) saveProductRow(db, {
      ...product,
      id: product.id || JSON.stringify([product.category, product.brand, product.name])
    }, {
      route: false
    });
    for (const route of snapshot.product_urls) {
      const id = resolveProductId(db, route.product_id);
      if (!id) throw new Error('Ссылка указывает на отсутствующий товар. Миграция отменена.');
      db.prepare('INSERT INTO product_urls VALUES (?,?,?)').run(route.category_slug, route.product_slug, id);
    }
    for (const {
      id
    } of db.prepare('SELECT id FROM products').all()) ensureProductRoute(db, id);
    for (const row of snapshot.reviews) {
      const review = JSON.parse(row.data);
      const productId = resolveProductId(db, review.device);
      const userId = review.userId && db.prepare('SELECT id FROM users WHERE id=?').get(review.userId) ? review.userId : null;
      const date = review.createdAt || new Date().toISOString();
      db.prepare('INSERT INTO reviews VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(row.id, productId, userId, review.author, review.rating, review.message, date, review.updatedAt || date, row.deleted ? new Date().toISOString() : null, productId ? null : review.device, userId ? null : review.userId || null);
    }
    for (const favorite of snapshot.user_favorites) {
      const id = resolveProductId(db, favorite.product_id);
      if (!id) throw new Error('Избранное ссылается на отсутствующий товар. Миграция отменена.');
      db.prepare('INSERT INTO user_favorites VALUES (?,?)').run(favorite.user_id, id);
    }
    copyRows(db, 'user_sessions', ['token', 'user_id', 'expires'], snapshot.user_sessions);
    copyRows(db, 'sessions', ['token', 'expires'], snapshot.sessions);
    for (const migration of snapshot.migrations) db.prepare('INSERT OR IGNORE INTO migrations(name) VALUES (?)').run(migration.name);
    db.prepare('INSERT INTO migrations(name) VALUES (?)').run('relational-v1');
    if (legacy) {
      for (const table of ['products', 'reviews', 'users', 'user_favorites', 'administrator', 'sessions', 'user_sessions']) {
        if (db.prepare('SELECT COUNT(*) count FROM ' + table).get().count !== snapshot[table].length) throw new Error('Не совпало число записей: ' + table);
      }
    }
    if (db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Нарушены связи в базе. Миграция отменена.');
    if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw new Error('Ошибка целостности базы.');
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  } finally {
    db.exec('PRAGMA foreign_keys=ON');
  }
}
function updateSpecificationDefinitions(db) {
  const version = 'vacuum-specifications-v1';
  if (db.prepare('SELECT name FROM migrations WHERE name=?').get(version)) return;
  transaction(db, () => {
    if (db.prepare('SELECT name FROM migrations WHERE name=?').get(version)) return;
    seedSpecifications(db);
    for (const category of db.prepare('SELECT * FROM categories').all()) syncCategorySpecifications(db, category);
    db.prepare('INSERT INTO migrations(name) VALUES (?)').run(version);
  });
}

export function withDatabase(action) {
  const directory = join(process.cwd(), 'data');
  mkdirSync(directory, {
    recursive: true
  });
  const db = new DatabaseSync(join(directory, 'gadgetcompare.sqlite'), {
    timeout: 10000
  });
  try {
    db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
    migrate(db, directory);
    updateSpecificationDefinitions(db);
    return action(db);
  } finally {
    db.close();
  }
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withDatabase } from '../lib/database.mjs';
import { readProducts, readReviews, resolveProductId, saveProductRow, transaction, ensureCategory } from '../lib/db-data.mjs';
import { insertReviews } from '../lib/reviews-db.mjs';
import { comparisonRows } from '../lib/product-specs.mjs';
import { sameOrigin } from '../lib/admin-db.mjs';
const project = dirname(dirname(fileURLToPath(import.meta.url)));
const oldId = JSON.stringify(['Смартфон', 'Test', 'Тестовая модель']);
const original = {
  id: oldId,
  category: 'Смартфон',
  brand: 'Test',
  name: 'Тестовая модель',
  price: 120000,
  screen: 6.1,
  storage: 128,
  ram: 8,
  processor: 'Test CPU',
  battery: '4000 мАч',
  details: 'Описание',
  image: 'https://example.com/test.jpg',
  imageAuthor: 'Автор',
  imageSource: 'https://example.com/source',
  imageLicense: 'CC BY',
  imageLicenseUrl: 'https://example.com/license',
  videoUrl: 'https://www.youtube.com/watch?v=abcdefghijk'
};
function isolated(action) {
  const previous = process.cwd();
  const directory = mkdtempSync(join(tmpdir(), 'gadgetcompare-test-'));
  mkdirSync(join(directory, 'lib'));
  mkdirSync(join(directory, 'data'));
  copyFileSync(join(project, 'lib/schema.sql'), join(directory, 'lib/schema.sql'));
  writeFileSync(join(directory, 'gadgets.json'), JSON.stringify([original]));
  process.chdir(directory);
  try {
    return action(directory);
  } finally {
    process.chdir(previous);
    rmSync(directory, {
      recursive: true,
      force: true
    });
  }
}
function legacyFixture(orphan = false) {
  const db = new DatabaseSync('data/gadgetcompare.sqlite');
  db.exec(`
 CREATE TABLE products(id TEXT PRIMARY KEY,data TEXT NOT NULL);
 CREATE TABLE categories(name TEXT PRIMARY KEY);
 CREATE TABLE reviews(id TEXT PRIMARY KEY,data TEXT NOT NULL,deleted INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE migrations(name TEXT PRIMARY KEY);
 CREATE TABLE product_urls(category_slug TEXT,product_slug TEXT,product_id TEXT,PRIMARY KEY(category_slug,product_slug));
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,name TEXT,salt TEXT,hash TEXT,created_at TEXT);
 CREATE TABLE user_sessions(token TEXT PRIMARY KEY,user_id TEXT,expires INTEGER);
 CREATE TABLE user_favorites(user_id TEXT,product_id TEXT,PRIMARY KEY(user_id,product_id));
 CREATE TABLE administrator(id INTEGER PRIMARY KEY,salt TEXT,hash TEXT);
 CREATE TABLE sessions(token TEXT PRIMARY KEY,expires INTEGER);
 CREATE TABLE login_limit(id INTEGER PRIMARY KEY,attempts INTEGER,started INTEGER);
 CREATE TABLE user_login_limits(key TEXT PRIMARY KEY,attempts INTEGER,started INTEGER);
 `);
  db.prepare('INSERT INTO products VALUES (?,?)').run(oldId, JSON.stringify(original));
  db.prepare('INSERT INTO categories VALUES (?)').run('Смартфон');
  db.exec(`INSERT INTO users VALUES ('user-1','fixture@example.test','Тестер','original-salt','original-hash','2026-01-01T00:00:00Z');
 INSERT INTO administrator VALUES (1,'admin-salt','admin-hash');
 INSERT INTO sessions VALUES ('admin-token',9999999999999);
 INSERT INTO user_sessions VALUES ('user-token','user-1',9999999999999);
 INSERT INTO migrations VALUES ('initial');`);
  db.prepare('INSERT INTO product_urls VALUES (?,?,?)').run('smartphones', 'test-model', oldId);
  db.prepare('INSERT INTO user_favorites VALUES (?,?)').run('user-1', orphan ? 'missing-product' : oldId);
  for (const [id, deleted] of [['review-active', 0], ['review-deleted', 1]]) {
    db.prepare('INSERT INTO reviews VALUES (?,?,?)').run(id, JSON.stringify({
      device: oldId,
      userId: 'user-1',
      author: 'Тестер',
      rating: 5,
      message: 'Тестовый отзыв',
      createdAt: '2026-01-02T00:00:00Z'
    }), deleted);
  }
  db.close();
}
test('legacy migration preserves credentials, relations, URLs, media and deleted reviews; rerun is idempotent', () => isolated(directory => {
  legacyFixture();
  const id = withDatabase(db => {
    const [product] = readProducts(db);
    assert.match(product.id, /^[a-f0-9-]{36}$/);
    assert.equal(resolveProductId(db, oldId), product.id);
    for (const key of ['name', 'brand', 'category', 'price', 'details', 'screen', 'storage', 'ram', 'processor', 'battery', 'image', 'imageAuthor', 'imageSource', 'imageLicense', 'imageLicenseUrl', 'videoUrl']) assert.equal(product[key], original[key], key);
    assert.equal(product.slug, 'test-model');
    assert.equal(db.prepare('SELECT hash FROM users').get().hash, 'original-hash');
    assert.equal(db.prepare('SELECT salt FROM administrator').get().salt, 'admin-salt');
    assert.equal(db.prepare('SELECT token FROM sessions').get().token, 'admin-token');
    assert.equal(db.prepare('SELECT product_id FROM user_favorites').get().product_id, product.id);
    assert.equal(readReviews(db)[0].device, product.id);
    assert.equal(readReviews(db)[0].userId, 'user-1');
    assert.equal(readReviews(db, true).length, 1);
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    for (const {
      name
    } of db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()) {
      assert(!db.prepare('PRAGMA table_info(' + name + ')').all().some(c => c.name === 'data'), name);
    }
    return product.id;
  });
  assert.equal(withDatabase(db => readProducts(db)[0].id), id);
  assert.equal(readdirSync(join(directory, 'data/backups')).length, 1);
}));
test('invalid legacy relation aborts the whole migration and leaves original data intact', () => isolated(directory => {
  legacyFixture(true);
  assert.throws(() => withDatabase(() => {}), /Избранное/);
  const db = new DatabaseSync('data/gadgetcompare.sqlite');
  try {
    assert(db.prepare('PRAGMA table_info(products)').all().some(c => c.name === 'data'));
    assert.equal(db.prepare('SELECT id FROM products').get().id, oldId);
    assert.equal(db.prepare('SELECT hash FROM users').get().hash, 'original-hash');
    assert.equal(db.prepare('SELECT COUNT(*) n FROM reviews').get().n, 2);
  } finally {
    db.close();
  }
  assert.equal(readdirSync(join(directory, 'data/backups')).length, 1);
}));
test('fresh database seeds once, enforces foreign keys and prevents duplicate Cyrillic names', () => isolated(() => {
  withDatabase(db => {
    const [product] = readProducts(db);
    assert.equal(readProducts(db).length, 1);
    assert.throws(() => db.prepare('INSERT INTO user_favorites VALUES (?,?)').run('absent-user', product.id), /FOREIGN KEY/);
    const count = db.prepare('SELECT COUNT(*) n FROM product_specifications').get().n;
    assert.throws(() => transaction(db, () => saveProductRow(db, {
      ...original,
      id: 'new-id',
      name: 'ТЕСТОВАЯ МОДЕЛЬ'
    })), /уже есть/);
    assert.equal(readProducts(db).length, 1);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM product_specifications').get().n, count);
    transaction(db, () => saveProductRow(db, {
      ...original,
      id: 'another-id',
      brand: 'Another'
    }));
    const urls = readProducts(db).map(p => p.slug);
    assert.equal(new Set(urls).size, 2);
    assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  });
  assert.equal(withDatabase(db => readProducts(db).length), 2);
}));
test('review replay cannot resurrect a deleted review; product trash preserves specifications and relations', () => isolated(() => {
  withDatabase(db => {
    const [product] = readProducts(db);
    const review = {
      id: 'review-1',
      device: oldId,
      author: 'Тестер',
      rating: 4,
      message: 'Данные сохранены.'
    };
    insertReviews(db, [review]);
    insertReviews(db, [review]);
    assert.equal(readReviews(db).length, 1);
    db.prepare('UPDATE reviews SET deleted_at=? WHERE id=?').run(new Date().toISOString(), review.id);
    insertReviews(db, [review]);
    assert.equal(readReviews(db).length, 0);
    assert.equal(readReviews(db, true).length, 1);
    db.prepare('UPDATE products SET deleted_at=? WHERE id=?').run(new Date().toISOString(), product.id);
    assert.equal(readProducts(db).length, 0);
    assert.equal(readProducts(db, {
      deleted: true
    })[0].storage, 128);
    db.prepare('UPDATE products SET deleted_at=NULL WHERE id=?').run(product.id);
    assert.equal(readProducts(db)[0].id, product.id);
    const category = ensureCategory(db, 'Игровые устройства', 'laptop');
    assert(db.prepare('SELECT * FROM category_specifications WHERE category_id=? AND specification_id=?').get(category.id, 'gpu'));
  });
}));
test('comparison marks better values only and leaves ties, missing values and ambiguous parameters unmarked', () => {
  const a = {
    id: 'a',
    category: 'Смартфон',
    storage: 128,
    ram: 8,
    price: 100000,
    screen: 6.1
  };
  const b = {
    id: 'b',
    category: 'Смартфон',
    storage: 256,
    ram: 8,
    price: 120000,
    screen: 6.8
  };
  const rows = comparisonRows([a, b]);
  assert.deepEqual(rows.find(r => r.key === 'storage').winners, ['b']);
  assert.deepEqual(rows.find(r => r.key === 'price').winners, ['a']);
  assert.deepEqual(rows.find(r => r.key === 'ram').winners, []);
  assert.deepEqual(rows.find(r => r.key === 'screen').winners, []);
  assert.deepEqual(comparisonRows([a, {
    ...b,
    storage: null
  }]).find(r => r.key === 'storage').winners, []);
});
test('same-origin check accepts the actual local host and rejects foreign or missing origins', () => {
  const request = (origin, host = '127.0.0.1:5173') => new Request('http://localhost:5173/api/admin', {
    headers: {
      host,
      ...(origin ? {
        origin
      } : {})
    }
  });
  assert.equal(sameOrigin(request('http://127.0.0.1:5173')), true);
  assert.equal(sameOrigin(request('https://foreign.example')), false);
  assert.equal(sameOrigin(request('http://127.0.0.1:5174')), false);
  assert.equal(sameOrigin(request('null')), false);
  assert.equal(sameOrigin(request(null)), false);
});

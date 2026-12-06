import { randomUUID, createHash } from 'node:crypto';
import { allSpecifications, getSpecifications, specificationProfile } from './product-specs.mjs';
import { categoryPath, slugify } from './product-paths.mjs';
const normalized = value => value.trim().toLocaleLowerCase('ru');
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const identity = p => JSON.stringify([p.category, p.brand, p.name]);
export function transaction(db, action) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = action();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
export function seedSpecifications(db) {
  const insert = db.prepare('INSERT OR IGNORE INTO specifications VALUES (?,?,?,?,?,?,?)');
  const directions = {
    storage: 'max',
    ram: 'max',
    refreshRate: 'max',
    autonomy: 'max',
    weight: 'min'
  };
  for (const field of allSpecifications) insert.run(field.key, field.label, field.type, field.unit || '', field.min ?? null, field.step ?? null, directions[field.key] || null);
}
export function syncCategorySpecifications(db, category) {
  db.prepare('DELETE FROM category_specifications WHERE category_id=?').run(category.id);
  const insert = db.prepare('INSERT INTO category_specifications VALUES (?,?,?)');
  getSpecifications(category.name, {
    [category.name]: category.spec_profile
  }).forEach((field, index) => insert.run(category.id, field.key, index));
}
export function ensureCategory(db, name, profile = specificationProfile(name)) {
  const existing = db.prepare('SELECT * FROM categories WHERE name_key=?').get(normalized(name));
  if (existing) return existing;
  const base = categoryPath(name);
  let slug = base;
  let attempt = 1;
  while (db.prepare('SELECT id FROM categories WHERE slug=?').get(slug)) slug = base + '-' + ++attempt;
  const result = db.prepare('INSERT INTO categories(name,name_key,slug,spec_profile) VALUES (?,?,?,?)').run(name.trim(), normalized(name), slug, profile);
  const category = {
    id: Number(result.lastInsertRowid),
    name: name.trim(),
    slug,
    spec_profile: profile
  };
  syncCategorySpecifications(db, category);
  return category;
}
export function resolveProductId(db, value) {
  if (typeof value !== 'string') return null;
  if (db.prepare('SELECT id FROM products WHERE id=?').get(value)) return value;
  return db.prepare('SELECT product_id FROM product_aliases WHERE alias=?').get(value)?.product_id || null;
}
export function ensureProductRoute(db, productId) {
  const product = db.prepare('SELECT p.name,c.slug FROM products p JOIN categories c ON c.id=p.category_id WHERE p.id=?').get(productId);
  if (db.prepare('SELECT product_slug FROM product_urls WHERE product_id=? AND category_slug=?').get(productId, product.slug)) return;
  const base = slugify(product.name) || 'device';
  const suffix = createHash('sha256').update(productId).digest('hex').slice(0, 8);
  let slug = base;
  let count = 0;
  while (db.prepare('SELECT product_id FROM product_urls WHERE category_slug=? AND product_slug=?').get(product.slug, slug)) {
    count += 1;
    slug = base + '-' + suffix + (count > 1 ? '-' + count : '');
  }
  db.prepare('INSERT INTO product_urls VALUES (?,?,?)').run(product.slug, slug, productId);
}
export function saveProductRow(db, product, {
  route = true
} = {}) {
  const id = resolveProductId(db, product.id) || (uuidPattern.test(product.id || '') ? product.id : randomUUID());
  const category = ensureCategory(db, product.category);
  db.prepare('INSERT OR IGNORE INTO brands(name,name_key) VALUES (?,?)').run(product.brand.trim(), normalized(product.brand));
  const brand = db.prepare('SELECT id FROM brands WHERE name_key=?').get(normalized(product.brand));
  // SQLite lower() only folds ASCII. Compare in JavaScript so Cyrillic names
  // follow the same uniqueness rule as categories and brands.
  const duplicate = db.prepare('SELECT id,name FROM products WHERE category_id=? AND brand_id=? AND id<>?').all(category.id, brand.id, id).find(row => normalized(row.name) === normalized(product.name));
  if (duplicate) throw new Error('Товар с таким названием и брендом уже есть в категории.');
  const now = new Date().toISOString();
  const price = product.price ?? 0;
  if (!Number.isSafeInteger(price) || price < 0) throw new Error('Некорректная цена товара.');
  db.prepare(`INSERT INTO products(id,name,brand_id,category_id,price,description,created_at,updated_at,deleted_at)
  VALUES (?,?,?,?,?,?,?,?,NULL) ON CONFLICT(id) DO UPDATE SET
  name=excluded.name,brand_id=excluded.brand_id,category_id=excluded.category_id,price=excluded.price,
  description=excluded.description,updated_at=excluded.updated_at,deleted_at=NULL`).run(id, product.name.trim(), brand.id, category.id, price, product.details || '', product.created_at || now, now);
  for (const alias of new Set([product.id, identity(product), ...(product.legacyIds || [])].filter(Boolean))) {
    const other = resolveProductId(db, alias);
    if (other && other !== id) continue;
    db.prepare('INSERT OR IGNORE INTO product_aliases VALUES (?,?)').run(alias, id);
  }
  db.prepare('DELETE FROM product_specifications WHERE product_id=?').run(id);
  const insert = db.prepare('INSERT INTO product_specifications VALUES (?,?,?,?)');
  for (const field of allSpecifications) {
    const value = product[field.key];
    if (value == null || value === '') continue;
    if (field.type === 'number' && !Number.isFinite(value)) throw new Error('Некорректная характеристика «' + field.label + '».');
    insert.run(id, field.key, field.type === 'number' ? value : null, field.type === 'text' ? String(value) : null);
  }
  db.prepare('DELETE FROM product_images WHERE product_id=?').run(id);
  if (product.image) db.prepare('INSERT INTO product_images(product_id,url,author,source_url,license,license_url) VALUES (?,?,?,?,?,?)').run(id, product.image, product.imageAuthor || '', product.imageSource || '', product.imageLicense || '', product.imageLicenseUrl || '');
  db.prepare('DELETE FROM product_videos WHERE product_id=?').run(id);
  if (product.videoUrl) db.prepare('INSERT INTO product_videos(product_id,url) VALUES (?,?)').run(id, product.videoUrl);
  if (route) ensureProductRoute(db, id);
  return id;
}
export function readProducts(db, {
  deleted = false
} = {}) {
  const rows = db.prepare(`SELECT p.*,b.name brand,c.name category,c.slug urlCategory,u.product_slug slug,
  i.url image,i.author imageAuthor,i.source_url imageSource,i.license imageLicense,i.license_url imageLicenseUrl,v.url videoUrl
  FROM products p JOIN brands b ON b.id=p.brand_id JOIN categories c ON c.id=p.category_id
  LEFT JOIN product_urls u ON u.product_id=p.id AND u.category_slug=c.slug
  LEFT JOIN product_images i ON i.product_id=p.id LEFT JOIN product_videos v ON v.product_id=p.id
  WHERE p.deleted_at IS ${deleted ? 'NOT ' : ''}NULL ORDER BY p.created_at,p.rowid`).all();
  const values = db.prepare('SELECT * FROM product_specifications').all();
  const aliases = db.prepare('SELECT * FROM product_aliases').all();
  return rows.map(row => {
    const product = {
      id: row.id,
      name: row.name,
      brand: row.brand,
      category: row.category,
      price: row.price,
      details: row.description,
      image: row.image || '',
      imageAuthor: row.imageAuthor || '',
      imageSource: row.imageSource || '',
      imageLicense: row.imageLicense || '',
      imageLicenseUrl: row.imageLicenseUrl || '',
      videoUrl: row.videoUrl || '',
      urlCategory: row.urlCategory,
      slug: row.slug,
      created_at: row.created_at,
      updated_at: row.updated_at,
      deleted_at: row.deleted_at,
      legacyIds: aliases.filter(alias => alias.product_id === row.id).map(alias => alias.alias)
    };
    for (const field of allSpecifications) product[field.key] = field.type === 'number' ? null : '';
    for (const value of values.filter(value => value.product_id === row.id)) product[value.specification_id] = value.number_value ?? value.text_value;
    return product;
  });
}
export function readReviews(db, deleted = false) {
  return db.prepare('SELECT * FROM reviews WHERE deleted_at IS ' + (deleted ? 'NOT ' : '') + 'NULL ORDER BY created_at,rowid').all().map(row => ({
    id: row.id,
    device: row.product_id || row.legacy_device,
    author: row.author_name,
    rating: row.rating,
    message: row.message,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(row.user_id ? {
      userId: row.user_id
    } : {})
  }));
}

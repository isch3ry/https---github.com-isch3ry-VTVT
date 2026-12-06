import { randomUUID } from 'node:crypto';
import { validateProduct } from './admin-db.mjs';
import { ensureCategory, readProducts, saveProductRow, transaction } from './db-data.mjs';

const version = 'showcase-catalog-v1';
const matches = (a, b) => a.name === b.name && a.brand === b.brand && a.category === b.category;

// Apply this curated content once. Re-running the command preserves later edits.
export function installDemoCatalog(db, catalog) {
  if (!catalog || catalog.version !== 1 || !Array.isArray(catalog.updates) ||
      !Array.isArray(catalog.additions) || !Array.isArray(catalog.categories)) {
    throw new Error('Некорректный набор товаров для демонстрации.');
  }
  if (db.prepare('SELECT name FROM migrations WHERE name=?').get(version)) {
    return { alreadyApplied: true, updated: 0, added: 0 };
  }
  return transaction(db, () => {
    if (db.prepare('SELECT name FROM migrations WHERE name=?').get(version)) {
      return { alreadyApplied: true, updated: 0, added: 0 };
    }
    for (const category of catalog.categories) ensureCategory(db, category.name, category.profile);
    const current = [...readProducts(db), ...readProducts(db, { deleted: true })];
    let updated = 0;
    let added = 0;
    for (const item of catalog.updates) {
      const existing = current.find(product => matches(product, item));
      if (!existing || existing.deleted_at) continue;
      const product = validateProduct({
        ...existing, ...item, id: existing.id, price: existing.price,
        storage: existing.storage ?? item.storage,
        details: existing.details || item.details,
        videoUrl: existing.videoUrl || item.videoUrl || '',
      });
      saveProductRow(db, product);
      updated++;
    }
    for (const item of catalog.additions) {
      if (current.some(product => matches(product, item) || product.id === item.id)) continue;
      const product = validateProduct({ ...item, id: item.id || randomUUID() });
      saveProductRow(db, product);
      current.push(product);
      added++;
    }
    db.prepare('INSERT INTO migrations(name) VALUES (?)').run(version);
    return { alreadyApplied: false, updated, added };
  });
}

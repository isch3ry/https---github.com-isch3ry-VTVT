import { DatabaseSync, backup } from 'node:sqlite';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { withDatabase } from '../lib/database.mjs';
import { installDemoCatalog } from '../lib/demo-catalog.mjs';

const root = process.cwd();
const database = join(root, 'data/gadgetcompare.sqlite');
const catalog = JSON.parse(readFileSync(join(root, 'catalog-demo.json'), 'utf8').replace(/^\uFEFF/, ''));

if (existsSync(database)) {
  const directory = join(root, 'data/backups');
  mkdirSync(directory, { recursive: true });
  const filename = join(directory, 'before-showcase-' + Date.now() + '-' + randomUUID().slice(0, 8) + '.sqlite');
  const db = new DatabaseSync(database);
  try { await backup(db, filename); } finally { db.close(); }
  console.log('Резервная копия базы:', filename);
}

const result = withDatabase(db => installDemoCatalog(db, catalog));
console.log(result.alreadyApplied
  ? 'Набор уже установлен. Ваши последующие изменения сохранены.'
  : 'Обновлено устройств: ' + result.updated + '. Добавлено устройств: ' + result.added + '.');

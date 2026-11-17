import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const catalogFile = join(process.cwd(), 'gadgets.json');
const categories = new Set(['Смартфон', 'Планшет']);
let pendingWrite = Promise.resolve();

async function readCatalog() {
  const products = JSON.parse(await readFile(catalogFile, 'utf8'));

  if (!Array.isArray(products)) {
    throw new Error('Некорректный формат gadgets.json');
  }

  return products;
}

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function GET() {
  try {
    return json(await readCatalog());
  } catch {
    return json({ error: 'Не удалось прочитать gadgets.json.' }, 500);
  }
}

export async function POST(request) {
  const host = request.headers.get('host');
  const origin = request.headers.get('origin');

  if (host !== 'localhost:5173' || origin !== 'http://localhost:5173') {
    return json({ error: 'Откройте админ-панель на http://localhost:5173.' }, 403);
  }

  const input = await request.json().catch(() => null);

  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return json({ error: 'Некорректные данные товара.' }, 400);
  }

  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const brand = typeof input.brand === 'string' ? input.brand.trim() : '';
  const { category, screen, storage, price, ram } = input;

  if (
    !name || name.length > 100 || !brand || brand.length > 60 ||
    !categories.has(category) ||
    !Number.isFinite(screen) || screen <= 0 ||
    !Number.isSafeInteger(storage) || storage < 1 ||
    !Number.isSafeInteger(price) || price < 0 ||
    (ram != null && (!Number.isSafeInteger(ram) || ram < 1))
  ) {
    return json({ error: 'Проверьте название, бренд, категорию и числовые поля.' }, 400);
  }

  const product = {
    name,
    brand,
    category,
    screen,
    storage,
    price,
    ram: ram ?? null,
    processor: typeof input.processor === 'string'
      ? input.processor.trim().slice(0, 100) || 'Нет данных'
      : 'Нет данных',
    battery: typeof input.battery === 'string'
      ? input.battery.trim().slice(0, 100) || null
      : null,
    details: typeof input.details === 'string'
      ? input.details.trim().slice(0, 240)
      : '',
  };

  const write = pendingWrite.then(async () => {
    const products = await readCatalog();
    const nextProducts = [...products, product];
    const tempFile = `${catalogFile}.${randomUUID()}.tmp`;

    try {
      await writeFile(tempFile, `${JSON.stringify(nextProducts, null, 2)}\n`, 'utf8');
      await rename(tempFile, catalogFile);
    } finally {
      await rm(tempFile, { force: true }).catch(() => {});
    }

    return product;
  });

  pendingWrite = write.catch(() => {});

  try {
    return json(await write, 201);
  } catch {
    return json({ error: 'Не удалось записать товар в gadgets.json.' }, 500);
  }
}
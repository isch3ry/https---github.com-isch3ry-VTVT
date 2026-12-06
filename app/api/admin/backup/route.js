import { DatabaseSync, backup } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { withDatabase } from '../../../../lib/database.mjs';
import { sessionValid } from '../../../../lib/admin-db.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request) {
  if (!withDatabase(db => Boolean(sessionValid(db, request)))) return Response.json({
    error: 'Войдите как администратор.'
  }, {
    status: 401
  });
  const directory = join(process.cwd(), 'data', 'backups');
  mkdirSync(directory, {
    recursive: true
  });
  const filename = 'gadgetcompare-' + new Date().toISOString().slice(0, 10) + '-' + randomUUID().slice(0, 8) + '.sqlite';
  const path = join(directory, filename);
  const db = new DatabaseSync(join(process.cwd(), 'data', 'gadgetcompare.sqlite'));
  try {
    await backup(db, path);
  } finally {
    db.close();
  }
  const bytes = await readFile(path);
  return new Response(bytes, {
    headers: {
      'Content-Type': 'application/vnd.sqlite3',
      'Content-Disposition': 'attachment; filename="' + filename + '"',
      'Cache-Control': 'no-store'
    }
  });
}

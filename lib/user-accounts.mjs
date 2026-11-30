import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { withDatabase } from './admin-db.mjs';

const digest = (value) => createHash('sha256').update(value).digest('hex');
const lifetime = 7 * 24 * 60 * 60 * 1000;

export function withUsers(action) {
  return withDatabase((db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS user_sessions (
        token TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS user_favorites (
        user_id TEXT NOT NULL, product_id TEXT NOT NULL,
        PRIMARY KEY(user_id, product_id)
      );
      CREATE TABLE IF NOT EXISTS user_login_limits (
        key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, started INTEGER NOT NULL
      );
    `);
    return action(db);
  });
}

function sessionToken(request) {
  return request.headers.get('cookie')?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith('gc_user='))?.slice(8) || '';
}

export function currentUser(db, request) {
  const token = sessionToken(request);
  if (!token || token.length > 128) return null;
  return db.prepare(`SELECT u.id,u.email,u.name,u.created_at FROM users u
    JOIN user_sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires>?`)
    .get(digest(token), Date.now()) || null;
}

export function accountState(db, request) {
  const user = currentUser(db, request);
  if (!user) return { user: null, favoriteIds: [] };
  const favoriteIds = db.prepare(`SELECT f.product_id FROM user_favorites f
    JOIN products p ON p.id=f.product_id WHERE f.user_id=?`).all(user.id).map((row) => row.product_id);
  return { user, favoriteIds };
}

export function authCookie(token, request, clear = false) {
  return 'gc_user=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
    (clear ? 0 : lifetime / 1000) + (new URL(request.url).protocol === 'https:' ? '; Secure' : '');
}

export function logOutUser(db, request) {
  const token = sessionToken(request);
  if (token) db.prepare('DELETE FROM user_sessions WHERE token=?').run(digest(token));
}

export function authenticateUser(db, body) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body.password;
  const register = body.action === 'register';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      typeof password !== 'string' || password.length > 128 || !password) {
    return { error: 'Проверьте адрес почты и пароль.', status: 400 };
  }
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (register && (!name || name.length > 40 || password.length < 12)) {
    return { error: 'Укажите имя до 40 символов и пароль от 12 до 128 символов.', status: 400 };
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    const now = Date.now();
    const key = digest(email);
    db.prepare('DELETE FROM user_login_limits WHERE started<?').run(now - 3600000);
    const limit = db.prepare('SELECT * FROM user_login_limits WHERE key=?').get(key);
    if (limit && now - limit.started < 60000 && limit.attempts >= 5) {
      db.exec('COMMIT'); return { error: 'Слишком много попыток. Повторите через минуту.', status: 429 };
    }
    let user = db.prepare('SELECT * FROM users WHERE email=?').get(email);
    if (register && user) {
      db.exec('COMMIT'); return { error: 'Аккаунт с такой почтой уже существует. Войдите в него.', status: 409 };
    }
    if (register) {
      const salt = randomBytes(16).toString('hex');
      user = { id: randomUUID(), email, name };
      db.prepare('INSERT INTO users VALUES (?,?,?,?,?,?)').run(
        user.id, email, name, salt, scryptSync(password, salt, 64).toString('hex'), new Date().toISOString()
      );
    } else {
      const computed = scryptSync(password, user?.salt || 'gadgetcompare-missing-user', 64);
      const valid = user && timingSafeEqual(Buffer.from(user.hash, 'hex'), computed);
      if (!valid) {
        const started = limit && now - limit.started < 60000 ? limit.started : now;
        const attempts = started === limit?.started ? limit.attempts + 1 : 1;
        db.prepare('INSERT OR REPLACE INTO user_login_limits VALUES (?,?,?)').run(key, attempts, started);
        db.exec('COMMIT'); return { error: 'Неверная почта или пароль.', status: 401 };
      }
    }
    db.prepare('DELETE FROM user_login_limits WHERE key=?').run(key);
    db.prepare('DELETE FROM user_sessions WHERE expires<=?').run(now);
    const token = randomBytes(32).toString('hex');
    db.prepare('INSERT INTO user_sessions VALUES (?,?,?)').run(digest(token), user.id, now + lifetime);
    db.exec('COMMIT');
    return { token };
  } catch (error) { db.exec('ROLLBACK'); throw error; }
}

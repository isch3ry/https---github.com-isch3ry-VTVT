PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS categories (
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE,
 slug TEXT NOT NULL UNIQUE, spec_profile TEXT NOT NULL DEFAULT 'general'
);
CREATE TABLE IF NOT EXISTS brands (id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS products (
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100),
 brand_id INTEGER NOT NULL REFERENCES brands(id),
 category_id INTEGER NOT NULL REFERENCES categories(id),
 price INTEGER NOT NULL CHECK(price >= 0),
 description TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT,
 UNIQUE(category_id, brand_id, name)
);
CREATE TABLE IF NOT EXISTS product_aliases (
 alias TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS specifications (
 id TEXT PRIMARY KEY, label TEXT NOT NULL,
 data_type TEXT NOT NULL CHECK(data_type IN ('number','text')),
 unit TEXT NOT NULL DEFAULT '', min_value REAL, step REAL,
 best_direction TEXT CHECK(best_direction IN ('min','max'))
);
CREATE TABLE IF NOT EXISTS category_specifications (
 category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
 specification_id TEXT NOT NULL REFERENCES specifications(id), position INTEGER NOT NULL,
 PRIMARY KEY(category_id, specification_id)
);
CREATE TABLE IF NOT EXISTS product_specifications (
 product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
 specification_id TEXT NOT NULL REFERENCES specifications(id),
 number_value REAL, text_value TEXT,
 PRIMARY KEY(product_id, specification_id),
 CHECK((number_value IS NOT NULL AND text_value IS NULL) OR (number_value IS NULL AND text_value IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS product_images (
 id INTEGER PRIMARY KEY, product_id TEXT NOT NULL UNIQUE REFERENCES products(id) ON DELETE CASCADE,
 url TEXT NOT NULL, author TEXT NOT NULL DEFAULT '', source_url TEXT NOT NULL DEFAULT '',
 license TEXT NOT NULL DEFAULT '', license_url TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS product_videos (
 id INTEGER PRIMARY KEY, product_id TEXT NOT NULL UNIQUE REFERENCES products(id) ON DELETE CASCADE, url TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS product_urls (
 category_slug TEXT NOT NULL, product_slug TEXT NOT NULL,
 product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
 PRIMARY KEY(category_slug, product_slug), UNIQUE(product_id, category_slug)
);
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE,
 name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 40),
 salt TEXT NOT NULL, hash TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reviews (
 id TEXT PRIMARY KEY, product_id TEXT REFERENCES products(id),
 user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
 author_name TEXT NOT NULL CHECK(length(trim(author_name)) BETWEEN 1 AND 40),
 rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
 message TEXT NOT NULL CHECK(length(trim(message)) BETWEEN 1 AND 1000),
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT,
 legacy_device TEXT, legacy_user_id TEXT
);
CREATE TABLE IF NOT EXISTS user_sessions (
 token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS user_favorites (
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE, PRIMARY KEY(user_id, product_id)
);
CREATE TABLE IF NOT EXISTS user_login_limits (key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, started INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS administrator (id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT NOT NULL, hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
 token TEXT PRIMARY KEY, expires INTEGER NOT NULL,
 admin_id INTEGER NOT NULL DEFAULT 1 REFERENCES administrator(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS login_limit (id INTEGER PRIMARY KEY CHECK(id=1), attempts INTEGER NOT NULL, started INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_reviews_product ON reviews(product_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_reviews_user ON reviews(user_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expiry ON user_sessions(expires);
CREATE INDEX IF NOT EXISTS idx_product_alias_product ON product_aliases(product_id);

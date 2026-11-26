'use client';

import { useEffect, useState } from 'react';


const keys = {
  products: 'gadgetcompare.catalog.v2',
  reviews: 'gadgetcompare.reviews',
  favorites: 'gadgetcompare-favorites',
  comparison: 'gadgetcompare.comparison',
};

const identity = (p) => JSON.stringify([p.category, p.brand, p.name]);
const money = (value) => value == null ? 'Цена не указана' : value.toLocaleString('ru-RU') + ' ₸';
const productUrl = (p) => '/gadgets/' + encodeURIComponent(p.id);
const emptyProduct = {
  name: '', brand: '', category: 'Смартфон', price: '', screen: '', storage: '',
  ram: '', processor: '', battery: '', details: '', image: '', os: '', refreshRate: '',
};
const specs = [
  ['screen', 'Экран', '″'], ['storage', 'Память', ' ГБ'], ['ram', 'ОЗУ', ' ГБ'],
  ['processor', 'Процессор', ''], ['battery', 'Аккумулятор', ''],
  ['os', 'Операционная система', ''], ['refreshRate', 'Частота экрана', ' Гц'],
];
function read(key, fallback) {
  const saved = localStorage.getItem(key);
  if (saved === null) return fallback;
  const value = JSON.parse(saved);
  if (!Array.isArray(value)) throw new Error('Неверный формат сохранённых данных');
  return value;
}
async function initialProducts() {
  const response = await fetch('/api/gadgets', { cache: 'no-store' });
  if (!response.ok) throw new Error('Не удалось загрузить каталог с сервера.');
  const serverProducts = await response.json();
  if (!Array.isArray(serverProducts)) throw new Error('Сервер вернул неверный каталог.');

  return serverProducts;
}

function safeImage(value) {
  return typeof value === 'string' &&
    /^(https?:\/\/|data:image\/(png|jpeg|webp|gif);base64,)/i.test(value);
}
function Photo({ product }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [product.image]);
  return safeImage(product.image) && !failed
    ? <img className="device-photo" src={product.image} alt={product.name} onError={() => setFailed(true)} />
    : <div className="photo-empty"><span aria-hidden="true">▯</span><small>Фото пока нет</small></div>;
}
function decodeId(value) {
  if (!value?.startsWith('%')) return value;
  try { return decodeURIComponent(value); } catch { return value; }
}
export default function GadgetApp({ view = 'catalog', routeId }) {
  const [data, setData] = useState(null);
  const [categories, setCategories] = useState([]);
  const [auth, setAuth] = useState(null);
  const [busy, setBusy] = useState(false);
  const [categoryName, setCategoryName] = useState('');
  async function requestAdmin(payload) {
    const response = await fetch('/api/admin', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) {
      if (response.status === 401) setAuth((current) => ({ ...current, authenticated: false }));
      throw new Error(result.error || 'Не удалось выполнить действие.');
    }
    return result;
  }
  async function refreshAdmin() {
    const response = await fetch('/api/admin', { cache: 'no-store' });
    if (!response.ok) throw new Error('Не удалось загрузить категории.');
    const state = await response.json();
    setCategories(state.categories);
    setAuth(state);
    return state;
  }
  async function login(event) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get('password');
    setBusy(true);
    try {
      await requestAdmin({ action: 'login', password, setup: !auth.configured });
      await refreshAdmin();
      setNotice('Вход выполнен.');
    } catch (error) { setNotice(error.message); }
    finally { setBusy(false); }
  }
  async function logout() {
    try { await requestAdmin({ action: 'logout' }); await refreshAdmin(); }
    catch (error) { setNotice(error.message); }
  }
  async function addCategory(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await requestAdmin({ action: 'category', name: categoryName });
      setCategories(result.categories);
      setDraft((current) => ({ ...current, category: categoryName.trim() }));
      setCategoryName('');
      setNotice('Категория добавлена. Теперь можно создать товар.');
    } catch (error) { setNotice(error.message); }
    finally { setBusy(false); }
  }
  async function migrateLocalProducts() {
    setBusy(true);
    try {
      const saved = localStorage.getItem(keys.products);
      const products = saved !== null ? read(keys.products, []) : read('gadgetcompare.products', []);
      if (!products.length) { setNotice('Локальных товаров для переноса нет.'); return; }
      const normalized = products.map((p) => ({ ...p, id: p.id || identity(p) }));
      await requestAdmin({ action: 'import', products: normalized });
      const serverProducts = await initialProducts();
      setData((current) => ({ ...current, products: serverProducts }));
      await refreshAdmin();
      setNotice('Локальные товары перенесены в базу. Исходная копия осталась в браузере.');
    } catch (error) { setNotice(error.message); }
    finally { setBusy(false); }
  }
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [theme, setTheme] = useState('light');
  const [category, setCategory] = useState('Смартфон');
  const [query, setQuery] = useState('');
  const [brand, setBrand] = useState('');
  const [budget, setBudget] = useState('');
  const [storage, setStorage] = useState('');
  const [ram, setRam] = useState('');
  const [screen, setScreen] = useState('');
  const [sort, setSort] = useState('name');
  const [reviewFilter, setReviewFilter] = useState('');
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState(emptyProduct);
  const [pendingDelete, setPendingDelete] = useState(null);

  useEffect(() => {
    let active = true;
    let generation = 0;
    async function load() {
      const current = ++generation;
      try {
        const products = await initialProducts();
        await refreshAdmin();
        if (!active || current !== generation) return;
        const reviews = read(keys.reviews, []);
        const favorites = read(keys.favorites, []);
        const comparison = read(keys.comparison, []).map((p) => {
          const match = products.find((item) => item.id === p.id || identity(item) === identity(p));
          return match?.id;
        }).filter(Boolean);
        setData({ products, reviews, favorites, comparison: [...new Set(comparison)] });
        setError('');
      } catch {
        if (active && current === generation) setError('Не удалось загрузить каталог. Проверьте запуск Next.js и сообщения в терминале. Данные браузера сохранены.');
      }
    }
    const savedTheme = localStorage.getItem('gadgetcompare-theme') === 'dark' ? 'dark' : 'light';
    setTheme(savedTheme);
    document.documentElement.dataset.theme = savedTheme;
    load();
    const onStorage = () => load();
    window.addEventListener('storage', onStorage);
    return () => {
      active = false;
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  function commit(next, changedKeys) {
    // Если одна из записей не удалась, восстанавливаем предыдущие значения.
    const previous = [];
    try {
      for (const key of changedKeys.filter((key) => key !== 'products')) {
        previous.push([keys[key], localStorage.getItem(keys[key])]);
        const value = key === 'comparison'
          ? next.products.filter((p) => next.comparison.includes(p.id))
          : next[key];
        localStorage.setItem(keys[key], JSON.stringify(value));
      }
      setData(next);
      setNotice('');
      return true;
    } catch {
      for (const [key, value] of previous) {
        try {
          if (value === null) localStorage.removeItem(key);
          else localStorage.setItem(key, value);
        } catch {}
      }
      setData(next);
      setNotice('Основное действие выполнено. Не удалось сохранить часть локальных данных браузера.');
      return false;
    }
  }
  function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    try {
      localStorage.setItem('gadgetcompare-theme', next);
      document.documentElement.dataset.theme = next;
      setTheme(next);
    } catch { setNotice('Не удалось сохранить тему.'); }
  }
  function toggleFavorite(product) {
    const favorites = data.favorites.includes(product.name)
      ? data.favorites.filter((name) => name !== product.name)
      : [...data.favorites, product.name];
    commit({ ...data, favorites }, ['favorites']);
  }
  function toggleCompare(product) {
    const selected = data.products.filter((p) => data.comparison.includes(p.id));
    const exists = data.comparison.includes(product.id);
    if (!exists && selected.length && selected[0].category !== product.category) {
      setNotice('Для сравнения выберите устройства одной категории.');
      return;
    }
    if (!exists && selected.length >= 3) {
      setNotice('В сравнении уже три устройства. Уберите одно на странице сравнения.');
      return;
    }
    const comparison = exists
      ? data.comparison.filter((id) => id !== product.id)
      : [...data.comparison, product.id];
    commit({ ...data, comparison }, ['comparison']);
  }
  function reviewsFor(product) {
    return data.reviews.filter((r) => r.device === product.id || r.device === identity(product));
  }
  function rating(product) {
    const reviews = reviewsFor(product);
    return reviews.length
      ? (reviews.reduce((sum, r) => sum + Number(r.rating), 0) / reviews.length).toFixed(1)
      : null;
  }
  function chooseCategory(value) {
    setCategory(value);
    setBrand(''); setStorage(''); setRam(''); setScreen('');
  }
  function card(product) {
    const score = rating(product);
    return <article className="product-card" key={product.id}>
      <a className="photo-link" href={productUrl(product)}><Photo product={product} /></a>
      <div className="card-content">
        <div className="eyebrow">{product.category} · {product.brand}</div>
        <h2><a href={productUrl(product)}>{product.name}</a></h2>
        <p className="muted">{product.screen}″ · {product.storage} ГБ{product.ram ? ' · ОЗУ ' + product.ram + ' ГБ' : ''}</p>
        <p className="rating">{score ? '★ ' + score + ' · ' + reviewsFor(product).length + ' отзывов' : 'Пока без отзывов'}</p>
        <strong className="price">{money(product.price)}</strong>
        <div className="card-actions">
          <button className="primary" onClick={() => toggleCompare(product)}>{data.comparison.includes(product.id) ? 'Убрать' : 'Сравнить'}</button>
          <button className="icon-button" aria-label={'Избранное — ' + product.name} aria-pressed={data.favorites.includes(product.name)} onClick={() => toggleFavorite(product)}>{data.favorites.includes(product.name) ? '♥' : '♡'}</button>
          <a className="details-link" href={productUrl(product)}>Подробнее →</a>
        </div>
      </div>
    </article>;
  }
  function reviewCard(review, index) {
    const product = data.products.find((p) => p.id === review.device || identity(p) === review.device);
    return <article className="review-card" key={review.id || index}>
      <div className="review-meta"><strong>{review.author}</strong><span className="rating">{'★'.repeat(Number(review.rating))} · {review.rating}/5</span></div>
      {product && <a className="muted" href={productUrl(product)}>{product.name}</a>}
      <p>{review.message}</p>
      {review.createdAt && <time className="muted" dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString('ru-RU')}</time>}
    </article>;
  }
  function submitReview(event, product) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const author = values.get('author').trim();
    const message = values.get('message').trim();
    if (!author || !message) { setNotice('Заполните имя и текст отзыва.'); return; }
    const review = {
      id: crypto.randomUUID(), device: product.id, author, message,
      rating: Number(values.get('rating')), createdAt: new Date().toISOString(),
    };
    if (commit({ ...data, reviews: [...data.reviews, review] }, ['reviews'])) {
      form.reset(); setNotice('Отзыв опубликован в этом браузере.');
    }
  }
  function startEdit(product) {
    setEditing(product.id);
    setDraft({ ...emptyProduct, ...product });
    document.getElementById('editor')?.scrollIntoView({ behavior: 'smooth' });
  }
  async function uploadPhoto(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 700000) {
      setNotice('Выберите JPG, PNG или WebP размером до 700 КБ.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setDraft((current) => ({ ...current, image: reader.result }));
    reader.onerror = () => setNotice('Не удалось прочитать фотографию.');
    reader.readAsDataURL(file);
  }
  async function saveProduct(event) {
    event.preventDefault();
    if (!draft.name.trim() || !draft.brand.trim()) { setNotice('Укажите название и бренд.'); return; }
    if (draft.image && !safeImage(draft.image)) { setNotice('Укажите ссылку http/https или загрузите фотографию.'); return; }
    const duplicate = data.products.some((p) => p.id !== editing && identity(p).toLowerCase() === identity(draft).toLowerCase());
    if (duplicate) { setNotice('Товар с таким названием, брендом и категорией уже есть.'); return; }
    const product = {
      ...draft, id: editing || crypto.randomUUID(), name: draft.name.trim(), brand: draft.brand.trim(),
      price: Number(draft.price), screen: Number(draft.screen), storage: Number(draft.storage),
      ram: draft.ram === '' || draft.ram == null ? null : Number(draft.ram),
      refreshRate: draft.refreshRate === '' || draft.refreshRate == null ? null : Number(draft.refreshRate),
    };
    setBusy(true);
    try { await requestAdmin({ action: 'save', product }); }
    catch (error) { setNotice(error.message); return; }
    finally { setBusy(false); }
    const old = data.products.find((p) => p.id === editing);
    const products = editing ? data.products.map((p) => p.id === editing ? product : p) : [...data.products, product];
    const reviews = data.reviews.map((r) => old && r.device === identity(old) ? { ...r, device: product.id } : r);
    const favorites = data.favorites.map((name) => old && name === old.name ? product.name : name);
    if (commit({ ...data, products, reviews, favorites }, ['products', 'reviews', 'favorites', 'comparison'])) {
      setDraft(emptyProduct); setEditing(null); setNotice('Товар сохранён в базе данных.');
    }
  }
  async function deleteProduct(product) {
    setBusy(true);
    try { await requestAdmin({ action: 'delete', id: product.id }); }
    catch (error) { setNotice(error.message); return; }
    finally { setBusy(false); }
    const products = data.products.filter((p) => p.id !== product.id);
    const comparison = data.comparison.filter((id) => id !== product.id);
    const favorites = data.favorites.filter((name) => name !== product.name);
    // Отзывы остаются в хранилище и доступны после восстановления товара из резервной копии.
    if (commit({ ...data, products, comparison, favorites }, ['products', 'comparison', 'favorites'])) {
      setPendingDelete(null);
      if (editing === product.id) { setEditing(null); setDraft(emptyProduct); }
      setNotice('Товар удалён из каталога.');
    }
  }
  function exportData() {
    try {
      const backup = { version: 2, ...data };
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a'); link.href = url; link.download = 'gadgetcompare-backup.json';
      link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setNotice('Не удалось скачать резервную копию.'); }
  }
  async function importData(event) {
    const file = event.target.files[0]; event.target.value = '';
    if (!file) return;
    try {
      const incoming = JSON.parse(await file.text());
      if (incoming.version !== 2 || !['products', 'reviews', 'favorites', 'comparison'].every((key) => Array.isArray(incoming[key]))) throw Error();
      if (!incoming.products.every((p) => typeof p.id === 'string' && typeof p.name === 'string' && typeof p.category === 'string' && p.category.trim().length > 0 && Number.isFinite(p.screen) && Number.isFinite(p.storage) && Number.isFinite(p.price))) throw Error();
      if (!incoming.reviews.every((r) => typeof r.device === 'string' && typeof r.author === 'string' && typeof r.message === 'string' && Number.isInteger(r.rating) && r.rating >= 1 && r.rating <= 5)) throw Error();
      if (!incoming.favorites.every((v) => typeof v === 'string') || !incoming.comparison.every((v) => typeof v === 'string')) throw Error();
      if (new Set(incoming.products.map((p) => p.id)).size !== incoming.products.length) throw Error();
      const merge = (first, second, getKey) => [...new Map([...first, ...second].map((item) => [getKey(item), item])).values()];
      const next = {
        products: merge(data.products, incoming.products, (p) => p.id),
        reviews: merge(data.reviews, incoming.reviews, (r) => r.id || JSON.stringify(r)),
        favorites: [...new Set([...data.favorites, ...incoming.favorites])],
        comparison: data.comparison,
      };
      await requestAdmin({ action: 'import', products: next.products });
      await refreshAdmin();
      if (commit(next, ['products', 'reviews', 'favorites'])) setNotice('Данные из копии добавлены. Существующие записи с тем же идентификатором обновлены.');
    } catch { setNotice('Не удалось импортировать файл. Выберите резервную копию GadgetCompare.'); }
  }

  const titles = { catalog: 'Каталог устройств', favorites: 'Избранное', compare: 'Сравнение устройств', reviews: 'Отзывы владельцев', admin: 'Управление каталогом' };
  if (!data) return <main className="gc-shell"><p role="status">{error || 'Загрузка каталога…'}</p></main>;
  const product = data.products.find((p) => p.id === decodeId(routeId) || identity(p) === decodeId(routeId));
  const categoryProducts = data.products.filter((p) => p.category === category);
  const brands = [...new Set(categoryProducts.map((p) => p.brand))].sort();
  const numericOptions = (key) => [...new Set(categoryProducts.map((p) => p[key]).filter((value) => value != null && value !== ''))].sort((a, b) => a - b);
  const visible = data.products.filter((p) =>
    p.category === category && (view !== 'favorites' || data.favorites.includes(p.name)) &&
    (!query || (p.name + ' ' + p.brand + ' ' + (p.processor || '')).toLowerCase().includes(query.toLowerCase())) &&
    (!brand || p.brand === brand) && (!budget || p.price <= Number(budget)) &&
    (!storage || p.storage >= Number(storage)) && (!ram || p.ram >= Number(ram)) &&
    (!screen || p.screen >= Number(screen))
  ).sort((a, b) => {
    if (sort === 'price-asc') return (a.price ?? Infinity) - (b.price ?? Infinity);
    if (sort === 'price-desc') return (b.price ?? -Infinity) - (a.price ?? -Infinity);
    if (sort === 'storage') return b.storage - a.storage;
    if (sort === 'screen') return b.screen - a.screen;
    if (sort === 'rating') return Number(rating(b) || 0) - Number(rating(a) || 0);
    return a.name.localeCompare(b.name, 'ru');
  });
  const compared = data.products.filter((p) => data.comparison.includes(p.id));
  return <div className="gc-app">
    <header className="gc-header"><div className="gc-shell header-row">
      <a className="logo" href="/"><span>G</span> GadgetCompare</a>
      <nav aria-label="Основная навигация">
        {[['/', 'Каталог', 'catalog'], ['/compare', 'Сравнение (' + compared.length + ')', 'compare'], ['/reviews', 'Отзывы', 'reviews'], ['/favorites', 'Избранное', 'favorites'], ['/admin', 'Админ-панель', 'admin']].map(([href, label, key]) =>
          <a key={key} href={href} aria-current={view === key ? 'page' : undefined}>{label}</a>)}
      </nav>
      <button className="theme-button" onClick={toggleTheme} aria-label="Переключить тему">{theme === 'light' ? '◐ Тёмная' : '◑ Светлая'}</button>
    </div></header>
    <main className="gc-shell gc-main">
      <div className="page-heading"><p className="eyebrow">GADGETCOMPARE</p><h1>{view === 'product' ? product?.name || 'Устройство' : titles[view]}</h1>
        <p className="muted">{view === 'catalog' ? 'Выберите категорию и найдите устройство под свои задачи.' : view === 'admin' ? 'Товары, характеристики и фотографии вашего каталога.' : view === 'reviews' ? 'Опыт использования устройств от владельцев.' : ''}</p>
      </div>
      {notice && <div className="notice" role="status">{notice}<button aria-label="Закрыть сообщение" onClick={() => setNotice('')}>×</button></div>}
      {(view === 'catalog' || view === 'favorites') && <>
        {<div className="category-tabs" aria-label="Категория">{categories.map((name) => <button key={name} aria-pressed={category === name} onClick={() => chooseCategory(name)}>{name === 'Смартфон' ? 'Смартфоны' : name === 'Планшет' ? 'Планшеты' : name}</button>)}</div>}
        <div className="catalog-layout"><aside className="surface filters-panel">
          <h2>Подобрать устройство</h2>
          <label>Поиск<input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Название или процессор" /></label>
          <label>Бренд<select value={brand} onChange={(e) => setBrand(e.target.value)}><option value="">Любой бренд</option>{(view === 'favorites' ? [...new Set(data.products.map((p) => p.brand))] : brands).map((name) => <option key={name}>{name}</option>)}</select></label>
          <label>Цена до, ₸<input type="number" min="0" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="Без ограничения" /></label>
          <label>Память от<select value={storage} onChange={(e) => setStorage(e.target.value)}><option value="">Любой объём</option>{numericOptions('storage').map((v) => <option key={v} value={v}>{v} ГБ</option>)}</select></label>
          <label>ОЗУ от<select value={ram} onChange={(e) => setRam(e.target.value)}><option value="">Любой объём</option>{numericOptions('ram').map((v) => <option key={v} value={v}>{v} ГБ</option>)}</select></label>
          <label>{'Диагональ экрана от'}<select value={screen} onChange={(e) => setScreen(e.target.value)}><option value="">Любой экран</option>{numericOptions('screen').map((v) => <option key={v} value={v}>{v}″</option>)}</select></label>
          <button onClick={() => { setQuery(''); setBrand(''); setBudget(''); setStorage(''); setRam(''); setScreen(''); setSort('name'); }}>Сбросить фильтры</button>
        </aside><section aria-label="Каталог"><div className="catalog-toolbar"><span className="muted">Найдено устройств · {visible.length}</span><label>Сортировка<select value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="name">По названию</option><option value="price-asc">Сначала дешевле</option><option value="price-desc">Сначала дороже</option><option value="storage">Больше памяти</option><option value="screen">Больше экран</option><option value="rating">Выше оценка</option>
        </select></label></div><div className="product-grid">{visible.map(card)}</div>{!visible.length && <div className="empty-state">Устройств пока нет. Измените фильтры или добавьте модели в избранное.</div>}</section></div>
      </>}
      {view === 'product' && (!product ? <div className="empty-state">Товар не найден. <a href="/">Вернуться в каталог</a></div> : <>
        <a className="back-link" href="/">← В каталог</a>
        <section className="product-hero surface"><div className="hero-photo"><Photo product={product} /></div><div><p className="eyebrow">{product.category} · {product.brand}</p><h2>{product.name}</h2><p className="rating">{rating(product) ? '★ ' + rating(product) : 'Оценок пока нет'}</p><p className="hero-price">{money(product.price)}</p><p className="description">{product.details || 'Характеристики устройства представлены ниже.'}</p><div className="button-row"><button className="primary" onClick={() => toggleCompare(product)}>{data.comparison.includes(product.id) ? 'Убрать из сравнения' : 'К сравнению'}</button><button onClick={() => toggleFavorite(product)}>{data.favorites.includes(product.name) ? '♥ В избранном' : '♡ В избранное'}</button><a href="#product-reviews">Читать отзывы</a></div></div></section>
        <section className="surface section-panel"><h2>Характеристики</h2><dl className="spec-list">{specs.map(([key, label, unit]) => <div key={key}><dt>{label}</dt><dd>{product[key] == null || product[key] === '' ? 'Нет данных' : product[key] + unit}</dd></div>)}</dl></section>
        <section id="product-reviews" className="section-panel surface"><h2>Отзывы владельцев · {reviewsFor(product).length}</h2><div className="reviews-layout"><div className="review-feed">{reviewsFor(product).slice().reverse().map(reviewCard)}{!reviewsFor(product).length && <p className="muted">Поделитесь первым опытом использования этой модели.</p>}</div><form className="review-form" onSubmit={(e) => submitReview(e, product)}><h3>Ваш отзыв</h3><label>Имя<input name="author" required maxLength="40" /></label><label>Оценка<select name="rating" required defaultValue=""><option value="" disabled>Выберите оценку</option>{[5,4,3,2,1].map((v) => <option key={v} value={v}>{v} из 5</option>)}</select></label><label>Опыт использования<textarea name="message" rows="5" required maxLength="1000" /></label><button className="primary">Опубликовать отзыв</button></form></div></section>
      </>)}
      {view === 'compare' && <section className="surface section-panel">{compared.length === 0 ? <div className="empty-state">Выберите в каталоге до трёх устройств одной категории. <a href="/">Открыть каталог →</a></div> : <>
        <div className="compare-items">{compared.map((p) => <div key={p.id}><a href={productUrl(p)}>{p.name}</a><button onClick={() => toggleCompare(p)} aria-label={'Убрать ' + p.name}>Убрать</button></div>)}</div>
        {compared.length < 2 ? <p>Добавьте ещё одну модель этой категории. <a href="/">Выбрать устройство</a></p> : <div className="table-scroll"><table><caption>Характеристики выбранных моделей</caption><thead><tr><th scope="col">Характеристика</th>{compared.map((p) => <th scope="col" key={p.id}>{p.name}</th>)}</tr></thead><tbody>{[...specs, ['price','Цена',' ₸']].map(([key,label,unit]) => <tr key={key}><th scope="row">{label}</th>{compared.map((p) => <td key={p.id}>{p[key] == null || p[key] === '' ? 'Нет данных' : p[key] + unit}</td>)}</tr>)}</tbody></table></div>}
      </>}</section>}
      {view === 'reviews' && <><div className="surface reviews-toolbar"><label>Устройство<select value={reviewFilter} onChange={(e) => setReviewFilter(e.target.value)}><option value="">Все модели</option>{data.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><p className="muted">Чтобы оставить отзыв, откройте страницу устройства.</p></div><div className="review-feed">{data.reviews.filter((r) => !reviewFilter || r.device === reviewFilter || r.device === identity(data.products.find((p) => p.id === reviewFilter))).slice().reverse().map(reviewCard)}{!data.reviews.length && <div className="empty-state">Пока нет отзывов. <a href="/">Выбрать устройство</a></div>}</div></>}
      {view === 'admin' && auth && !auth.authenticated && <section className="surface section-panel">
        <h2>{auth.configured ? 'Вход администратора' : 'Создание пароля администратора'}</h2>
        <p className="muted">{auth.configured ? 'Войдите для изменения каталога и категорий.' : 'Задайте пароль от 12 символов. Сохраните его для следующего входа.'}</p>
        <form className="review-form" onSubmit={login}>
          <label>Пароль<input name="password" type="password" required minLength={auth.configured ? 1 : 12} maxLength={128} autoComplete={auth.configured ? 'current-password' : 'new-password'} /></label>
          <button className="primary" disabled={busy}>{auth.configured ? 'Войти' : 'Создать пароль и войти'}</button>
        </form>
      </section>}
      {view === 'admin' && auth?.authenticated && <>
        <div className="button-row"><button onClick={logout}>Выйти</button><button disabled={busy} onClick={migrateLocalProducts}>Перенести локальные товары в базу</button></div>
        <section className="surface section-panel"><h2>Категории</h2><p className="muted">{categories.join(' · ')}</p>
          <form className="category-create" onSubmit={addCategory}><label>Новая категория<input required maxLength={60} value={categoryName} onChange={(e) => setCategoryName(e.target.value)} placeholder="Например, Ноутбук" /></label><button className="primary" disabled={busy}>Добавить категорию</button></form>
        </section>
        <div className="admin-tools surface"><div><strong>Резервная копия</strong><p className="muted">Скачайте товары, отзывы и избранное перед переносом в другой браузер.</p></div><div className="button-row"><button onClick={exportData}>Скачать JSON</button><label className="file-button">Импорт копии<input type="file" accept=".json,application/json" onChange={importData} /></label></div></div>
        <section className="surface section-panel" id="editor"><h2>{editing ? 'Редактировать товар' : 'Добавить устройство'}</h2><form onSubmit={saveProduct}><div className="editor-grid">
          <label>Категория<select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>{categories.map((v) => <option key={v}>{v}</option>)}</select></label>
          {[['name','Название','text'],['brand','Бренд','text'],['price','Цена, ₸','number'],['screen','Диагональ, дюймы','number'],['storage','Память, ГБ','number'],['ram','ОЗУ, ГБ','number'],['processor','Процессор','text'],['battery','Аккумулятор','text'],['os','Операционная система','text'],['refreshRate','Частота экрана, Гц','number']].map(([key,label,type]) => <label key={key}>{label}<input type={type} value={draft[key] ?? ''} min={key === 'price' ? '0' : key === 'screen' ? '0.1' : '1'} step={key === 'screen' ? '0.1' : '1'} required={['name','brand','price','screen','storage'].includes(key)} maxLength={100} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} /></label>)}
        </div><label>Описание и дополнительные характеристики<textarea rows="3" maxLength="2000" value={draft.details} onChange={(e) => setDraft({ ...draft, details: e.target.value })} /></label>
        <div className="photo-editor"><div><label>Ссылка на фотографию<input type="url" value={draft.image?.startsWith('data:') ? '' : draft.image || ''} onChange={(e) => setDraft({ ...draft, image: e.target.value })} placeholder="https://..." /></label><label>Или загрузите JPG, PNG, WebP до 700 КБ<input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadPhoto} /></label>{draft.image && <button type="button" onClick={() => setDraft({ ...draft, image: '' })}>Убрать фото</button>}</div><div className="photo-preview"><Photo product={draft} /></div></div>
        <div className="button-row"><button disabled={busy} className="primary">{editing ? 'Сохранить изменения' : 'Добавить товар'}</button>{editing && <button type="button" onClick={() => { setEditing(null); setDraft(emptyProduct); }}>Отменить</button>}</div></form></section>
        <section className="surface section-panel"><h2>Товары · {data.products.length}</h2><label className="admin-search">Поиск товара<input value={query} onChange={(e) => setQuery(e.target.value)} /></label><div className="admin-list">{data.products.filter((p) => p.name.toLowerCase().includes(query.toLowerCase())).map((p) => <div className="admin-item" key={p.id}><div><a href={productUrl(p)}><strong>{p.name}</strong></a><p className="muted">{p.category} · {money(p.price)}</p></div><div className="button-row"><button onClick={() => startEdit(p)}>Редактировать</button><button className="danger" onClick={() => setPendingDelete(p.id)}>Удалить</button></div>{pendingDelete === p.id && <div className="delete-confirm"><span>Удалить «{p.name}» из каталога?</span><button disabled={busy} className="danger" onClick={() => deleteProduct(p)}>Да, удалить</button><button onClick={() => setPendingDelete(null)}>Отмена</button></div>}</div>)}</div></section>
      </>}
    </main><footer className="gc-shell gc-footer"><a className="logo" href="/">GadgetCompare</a><p>Каталог, сравнение и опыт владельцев.</p></footer>
  </div>;
}



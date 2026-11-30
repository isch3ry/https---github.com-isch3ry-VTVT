'use client';
import { useEffect, useRef, useState } from 'react';
import { useSite } from '../components/use-site';
import { PageFrame, Photo, PhotoCredit, ReviewCard } from '../components/site-ui';
import { keys, identity, money, productUrl, emptyProduct, read, initialProducts, safeImage, publishReviews } from '../components/site-utils.mjs';
import { allSpecifications, getSpecifications } from '../../lib/product-specs.mjs';
import { youtubeVideoUrl } from '../../lib/product-media.mjs';
export default function AdminScreen({ section = 'overview' }) {
  const site = useSite();
  const { data, setData, categories, setCategories, auth, notice, setNotice, requestAdmin, refreshAdmin, commit } = site;
  const [busy, setBusy] = useState(false);
  const [categoryName, setCategoryName] = useState('');
  const [query, setQuery] = useState('');
  const [pendingReview, setPendingReview] = useState(null);
  const [deletedReview, setDeletedReview] = useState(null);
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
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState(emptyProduct);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [photoQuery, setPhotoQuery] = useState('');
  const [photoStatus, setPhotoStatus] = useState('');
  const [searchingPhotos, setSearchingPhotos] = useState(false);
  const photoRequest = useRef(null);
  useEffect(() => {
    photoRequest.current?.abort();
    setPhotos([]); setPhotoStatus(''); setSearchingPhotos(false);
    const brand = draft.brand || '';
    setPhotoQuery(draft.name.toLowerCase().includes(brand.toLowerCase()) ? draft.name : (brand + ' ' + draft.name).trim());
    return () => photoRequest.current?.abort();
  }, [draft.name, draft.brand, editing]);
  function setProductImage(image, credit = {}) {
    setDraft((current) => ({ ...current, image, imageAuthor: '', imageSource: '', imageLicense: '', imageLicenseUrl: '', ...credit }));
  }
  async function searchPhotos() {
    if (!photoQuery.trim()) { setPhotoStatus('Сначала укажите название модели.'); return; }
    photoRequest.current?.abort();
    const controller = new AbortController();
    photoRequest.current = controller;
    setSearchingPhotos(true); setPhotos([]); setPhotoStatus('');
    try {
      const response = await fetch('/api/photos?q=' + encodeURIComponent(photoQuery.trim()), { signal: controller.signal, cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (photoRequest.current !== controller || controller.signal.aborted) return;
      setPhotos(result.photos);
      setPhotoStatus(result.photos.length ? 'Выберите фото именно вашей модели, затем сохраните товар.' : 'Подходящие фото не найдены. Уточните запрос или загрузите файл.');
    } catch (error) {
      if (!controller.signal.aborted) setPhotoStatus(error.message || 'Не удалось загрузить фото.');
    } finally {
      if (photoRequest.current === controller) setSearchingPhotos(false);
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
    reader.onload = () => setProductImage(reader.result);
    reader.onerror = () => setNotice('Не удалось прочитать фотографию.');
    reader.readAsDataURL(file);
  }
  async function saveProduct(event) {
    event.preventDefault();
    if (!draft.name.trim() || !draft.brand.trim()) { setNotice('Укажите название и бренд.'); return; }
    if (draft.image && !safeImage(draft.image)) { setNotice('Укажите ссылку http/https или загрузите фотографию.'); return; }
    if (draft.videoUrl && !youtubeVideoUrl(draft.videoUrl)) { setNotice('Укажите ссылку на видео YouTube или youtu.be.'); return; }
    const duplicate = data.products.some((p) => p.id !== editing && identity(p).toLowerCase() === identity(draft).toLowerCase());
    if (duplicate) { setNotice('Товар с таким названием, брендом и категорией уже есть.'); return; }
    const product = {
      ...draft, id: editing || crypto.randomUUID(), name: draft.name.trim(), brand: draft.brand.trim(),
      price: Number(draft.price),
      ...Object.fromEntries(allSpecifications.filter((field) => field.type === 'number').map((field) =>
        [field.key, draft[field.key] === '' || draft[field.key] == null ? null : Number(draft[field.key])]
      )),
    };
    setBusy(true);
    let savedProduct = product;
    try {
      const result = await requestAdmin({ action: 'save', product });
      savedProduct = result.products.find((item) => item.id === product.id);
    }
    catch (error) { setNotice(error.message); return; }
    finally { setBusy(false); }
    const old = data.products.find((p) => p.id === editing);
    const products = editing ? data.products.map((p) => p.id === editing ? savedProduct : p) : [...data.products, savedProduct];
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
      if (!incoming.products.every((p) => typeof p.id === 'string' && typeof p.name === 'string' && typeof p.category === 'string' && p.category.trim().length > 0 && (p.screen == null || Number.isFinite(p.screen)) && (p.storage == null || Number.isFinite(p.storage)) && Number.isFinite(p.price))) throw Error();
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
      const imported = await requestAdmin({ action: 'import', products: next.products });
      next.products = imported.products;
      next.reviews = await publishReviews(incoming.reviews);
      await refreshAdmin();
      if (commit(next, ['products', 'reviews', 'favorites'])) setNotice('Данные из копии добавлены. Существующие записи с тем же идентификатором обновлены.');
    } catch { setNotice('Не удалось завершить импорт. Проверьте файл и повторите. Уже перенесённые записи сохранятся без дублирования.'); }
  }


  async function moderateReview(review, deleted) {
    setBusy(true);
    try {
      const result = await requestAdmin({ action: 'review', id: review.id, deleted });
      setData((current) => ({ ...current, reviews: result.reviews }));
      setPendingReview(null);
      setDeletedReview(deleted ? review : null);
      setNotice(deleted ? 'Отзыв удалён с сайта.' : 'Отзыв восстановлен.');
    } catch (error) { setNotice(error.message); }
    finally { setBusy(false); }
  }
  const sections = [
    ['overview', '/admin', 'Обзор'],
    ['products', '/admin/products', 'Товары'],
    ['categories', '/admin/categories', 'Категории'],
    ['reviews', '/admin/reviews', 'Отзывы'],
    ['backup', '/admin/backup', 'Резервные копии'],
  ];
  const title = sections.find(([key]) => key === section)?.[2] || 'Админ-панель';
  if (!data) return <PageFrame site={site} view="admin" title="Админ-панель" />;
  return <PageFrame site={site} view="admin" title="Админ-панель" subtitle="Управляйте каталогом и отзывами в одном месте.">
      {auth && !auth.authenticated && <section className="surface section-panel admin-login">
        <h2>{auth.configured ? 'Вход администратора' : 'Создание пароля администратора'}</h2>
        <p className="muted">{auth.configured ? 'Войдите для изменения каталога и категорий.' : 'Задайте пароль от 12 символов. Сохраните его для следующего входа.'}</p>
        <form className="review-form" onSubmit={login}>
          <label>Пароль<input name="password" type="password" required minLength={auth.configured ? 1 : 12} maxLength={128} autoComplete={auth.configured ? 'current-password' : 'new-password'} /></label>
          <button className="primary" disabled={busy}>{auth.configured ? 'Войти' : 'Создать пароль и войти'}</button>
        </form>
      </section>}

    {auth?.authenticated && <div className="admin-workspace">
      <aside className="admin-sidebar surface">
        <p className="eyebrow">УПРАВЛЕНИЕ</p>
        <nav aria-label="Разделы админ-панели">{sections.map(([key,href,label]) => <a key={key} href={href} aria-current={section === key ? 'page' : undefined}>{label}</a>)}</nav>
        <a className="back-to-site" href="/">← Открыть сайт</a>
        <button className="logout-button" onClick={logout}>Выйти из аккаунта</button>
      </aside>
      <div className="admin-content"><div className="section-heading"><h2>{title}</h2>{section === 'products' && <a href="#editor">Добавить устройство ↓</a>}</div>

        {section === 'overview' && <>
          <div className="admin-stats">
            <a className="surface stat-card" href="/admin/products"><span>Товары в каталоге</span><strong>{data.products.length}</strong><small>Управлять товарами →</small></a>
            <a className="surface stat-card" href="/admin/categories"><span>Категории</span><strong>{categories.length}</strong><small>Добавить категорию →</small></a>
            <a className="surface stat-card" href="/admin/reviews"><span>Отзывы владельцев</span><strong>{data.reviews.length}</strong><small>Посмотреть отзывы →</small></a>
          </div>
          <section className="surface section-panel admin-intro"><h3>Каталог под вашим контролем</h3><p className="muted">Добавляйте устройства, уточняйте характеристики и следите за отзывами. Изменения товаров и отзывов сохраняются на сервере.</p><div className="button-row"><a className="button-link primary-link" href="/admin/products">Добавить товар</a><a className="button-link" href="/admin/backup">Скачать резервную копию</a></div></section>
        </>}
{section === 'categories' && <>        <section className="surface section-panel"><ul className="admin-category-list">{categories.map((name) => <li key={name}><strong>{name}</strong><span>Устройств: {data.products.filter((product) => product.category === name).length}</span></li>)}</ul>
          <form className="category-create" onSubmit={addCategory}><label>Новая категория<input required maxLength={60} value={categoryName} onChange={(e) => setCategoryName(e.target.value)} placeholder="Например, Ноутбук" /></label><button className="primary" disabled={busy}>Добавить категорию</button></form>
        </section>
</>}{section === 'backup' && <><div className='migration-tools surface'><h3>Перенос данных из браузера</h3><p className='muted'>Используйте для товаров, добавленных до подключения базы данных.</p><button disabled={busy} onClick={migrateLocalProducts}>Перенести локальные товары в базу</button></div>        <div className="admin-tools surface"><div><strong>Резервная копия</strong><p className="muted">Скачайте товары, отзывы и избранное перед переносом в другой браузер.</p></div><div className="button-row"><button onClick={exportData}>Скачать JSON</button><label className="file-button">Импорт копии<input type="file" accept=".json,application/json" onChange={importData} /></label></div></div>
</>}{section === 'products' && <>        <section className="surface section-panel" id="editor"><h2>{editing ? 'Редактировать товар' : 'Добавить устройство'}</h2><form onSubmit={saveProduct}><div className="editor-grid">
          <label>Категория<select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>{categories.map((v) => <option key={v}>{v}</option>)}</select></label>
          {[{ key: 'name', label: 'Название', type: 'text', required: true }, { key: 'brand', label: 'Бренд', type: 'text', required: true }, { key: 'price', label: 'Цена, ₸', type: 'number', min: 0, step: 1, required: true }, ...getSpecifications(draft.category)].map((field) => <label key={field.key}>{field.label}{field.unit ? ' (' + field.unit.trim() + ')' : ''}<input type={field.type} value={draft[field.key] ?? ''} min={field.min} step={field.step} required={field.required || false} maxLength={100} onChange={(e) => setDraft({ ...draft, [field.key]: e.target.value })} /></label>)}
        </div><label>Описание и дополнительные характеристики<textarea rows="3" maxLength="2000" value={draft.details} onChange={(e) => setDraft({ ...draft, details: e.target.value })} /></label>
        <label className="video-editor">Ссылка на видеообзор YouTube<input type="url" value={draft.videoUrl || ''} onChange={(e) => setDraft({ ...draft, videoUrl: e.target.value })} placeholder="https://www.youtube.com/watch?v=..." /></label>
        <section className="photo-search-panel" aria-label="Поиск фото из открытых источников">
          <h3>Фотографии из Wikimedia Commons</h3><div className="category-create"><label>Модель для поиска<input value={photoQuery} maxLength={160} onChange={(e) => setPhotoQuery(e.target.value)} placeholder="Например, Samsung Galaxy S24" /></label><button type="button" disabled={searchingPhotos} onClick={searchPhotos}>{searchingPhotos ? 'Ищем фото…' : 'Найти фото'}</button></div>
          <p className="muted" role="status">{photoStatus}</p>
          <div className="photo-results">{photos.map((photo) => <article key={photo.imageSource} className="photo-result">
            <img src={photo.image} alt={photo.title} loading="lazy" /><p>{photo.title}</p><PhotoCredit product={photo} />
            <button type="button" onClick={() => { setProductImage(photo.image, { imageAuthor: photo.imageAuthor, imageSource: photo.imageSource, imageLicense: photo.imageLicense, imageLicenseUrl: photo.imageLicenseUrl }); setPhotoStatus('Фотография выбрана. Нажмите «Сохранить изменения» или «Добавить товар».'); }}>Использовать фото</button>
          </article>)}</div>
        </section>
        <div className="photo-editor"><div><label>Ссылка на фотографию<input type="url" value={draft.image?.startsWith('data:') ? '' : draft.image || ''} onChange={(e) => setProductImage(e.target.value)} placeholder="https://..." /></label><label>Или загрузите JPG, PNG, WebP до 700 КБ<input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadPhoto} /></label>{draft.image && <button type="button" onClick={() => setProductImage('')}>Убрать фото</button>}</div><div className="photo-preview"><Photo product={draft} /><PhotoCredit product={draft} /></div></div>
        <div className="button-row"><button disabled={busy} className="primary">{editing ? 'Сохранить изменения' : 'Добавить товар'}</button>{editing && <button type="button" onClick={() => { setEditing(null); setDraft(emptyProduct); }}>Отменить</button>}</div></form></section>
        <section className="surface section-panel"><h2>Товары · {data.products.length}</h2><label className="admin-search">Поиск товара<input value={query} onChange={(e) => setQuery(e.target.value)} /></label><div className="admin-list">{data.products.filter((p) => p.name.toLowerCase().includes(query.toLowerCase())).map((p) => <div className="admin-item" key={p.id}><div><a href={productUrl(p)}><strong>{p.name}</strong></a><p className="muted">{p.category} · {money(p.price)}</p></div><div className="button-row"><button onClick={() => startEdit(p)}>Редактировать</button><button className="danger" onClick={() => setPendingDelete(p.id)}>Удалить</button></div>{pendingDelete === p.id && <div className="delete-confirm"><span>Удалить «{p.name}» из каталога?</span><button disabled={busy} className="danger" onClick={() => deleteProduct(p)}>Да, удалить</button><button onClick={() => setPendingDelete(null)}>Отмена</button></div>}</div>)}</div></section>
</>}
        {section === 'reviews' && <>
          <div className="surface reviews-toolbar"><label>Поиск по автору или тексту<input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Найти отзыв" /></label><span className="muted">Всего отзывов: {data.reviews.length}</span></div>
          {deletedReview && <div className="undo-review"><span>Последний удалённый отзыв можно вернуть.</span><button disabled={busy} onClick={() => moderateReview(deletedReview, false)}>Восстановить отзыв</button></div>}
          <div className="review-feed">{data.reviews.filter((r) => (r.author + ' ' + r.message).toLowerCase().includes(query.toLowerCase())).slice().reverse().map((review) => <ReviewCard key={review.id} review={review} site={site}>
            <div className="moderation-actions">
              {pendingReview === review.id ? <><span>Удалить этот отзыв с сайта?</span><button disabled={busy} className="danger" onClick={() => moderateReview(review, true)}>Да, удалить отзыв</button><button onClick={() => setPendingReview(null)}>Отмена</button></> : <button className="danger" onClick={() => setPendingReview(review.id)}>Удалить отзыв</button>}
            </div>
          </ReviewCard>)}</div>
          {!data.reviews.length && <div className="surface empty-state">Отзывов пока нет. Новые отзывы появятся здесь после публикации.</div>}
        </>}
      </div>
    </div>}
  </PageFrame>;
}


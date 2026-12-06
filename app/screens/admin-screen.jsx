'use client';

import { useEffect, useState } from 'react';
import { useSite } from '../components/use-site';
import { PageFrame, ReviewCard } from '../components/site-ui';
import { Dialog, ConfirmDialog, Pagination } from '../components/actions';
import ProductEditor from '../components/product-editor';
import { productUrl, money, keys, read, identity } from '../components/site-utils.mjs';
import { specificationProfiles, specificationProfile } from '../../lib/product-specs.mjs';
export default function AdminScreen({
  section = 'overview'
}) {
  const site = useSite();
  const {
    data,
    setData,
    auth,
    requestAdmin,
    refreshAdmin,
    setNotice
  } = site;
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [trash, setTrash] = useState(false);
  const [editor, setEditor] = useState(null);
  const [category, setCategory] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const [pendingImport, setPendingImport] = useState(null);
  const [formError, setFormError] = useState('');
  const [database, setDatabase] = useState(null);
  const [table, setTable] = useState('products');
  const sections = [['overview', '/admin', 'Обзор'], ['products', '/admin/products', 'Товары'], ['categories', '/admin/categories', 'Категории'], ['reviews', '/admin/reviews', 'Отзывы'], ['backup', '/admin/backup', 'Резервные копии'], ['database', '/admin/database', 'Структура БД']];
  useEffect(() => {
    setPage(1);
  }, [query, trash, section]);
  useEffect(() => {
    if (section === 'products' && new URLSearchParams(window.location.search).has('new')) setEditor({
      product: null
    });
  }, [section]);
  useEffect(() => {
    if (section !== 'database' || !auth?.authenticated) return;
    let active = true;
    fetch('/api/admin?database=1', {
      cache: 'no-store'
    }).then(async response => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (active) setDatabase(result.database);
    }).catch(err => {
      if (active) setNotice(err.message);
    });
    return () => {
      active = false;
    };
  }, [section, auth?.authenticated]);
  async function login(event) {
    event.preventDefault();
    setBusy(true);
    setFormError('');
    const password = new FormData(event.currentTarget).get('password');
    try {
      await requestAdmin({
        action: 'login',
        password,
        setup: !auth.configured
      });
      await refreshAdmin();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function perform(action) {
    setBusy(true);
    setFormError('');
    try {
      if (action.type === 'logout') {
        await requestAdmin({
          action: 'logout'
        });
        await refreshAdmin();
        setConfirmation(null);
        return;
      }
      const result = await requestAdmin(action.payload);
      if (result.products) {
        const ids = new Set(result.products.map(p => p.id));
        site.commit({
          ...data,
          products: result.products,
          comparison: data.comparison.filter(id => ids.has(id))
        }, ['comparison']);
      }
      if (result.reviews) setData(current => ({
        ...current,
        reviews: result.reviews
      }));
      await refreshAdmin();
      setConfirmation(null);
      setNotice(action.success || 'Изменения сохранены.');
    } catch (err) {
      setFormError(err.message);
      setNotice(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function saveCategory(event) {
    event.preventDefault();
    setBusy(true);
    setFormError('');
    try {
      await requestAdmin({
        action: category.id ? 'category-update' : 'category',
        id: category.id,
        name: category.name,
        profile: category.profile
      });
      const response = await fetch('/api/gadgets', {
        cache: 'no-store'
      });
      if (!response.ok) throw new Error('Категория сохранена. Обновите каталог.');
      const products = await response.json();
      setData(current => ({
        ...current,
        products
      }));
      await refreshAdmin();
      setCategory(null);
      setNotice('Категория сохранена.');
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }
  function downloadJson() {
    const backup = {
      version: 3,
      products: data.products,
      reviews: data.reviews,
      favorites: data.favorites,
      comparison: data.comparison,
      categories: auth.categoryDetails
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], {
      type: 'application/json'
    }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'gadgetcompare-catalog.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function downloadDatabase() {
    setBusy(true);
    try {
      const response = await fetch('/api/admin/backup', {
        cache: 'no-store'
      });
      if (!response.ok) throw new Error((await response.json()).error);
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'gadgetcompare-' + new Date().toISOString().slice(0, 10) + '.sqlite';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice('Полная копия базы скачана.');
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function chooseImport(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
      if (file.size > 15000000) throw new Error('Файл должен быть меньше 15 МБ.');
      const value = JSON.parse(await file.text());
      if (![2, 3].includes(value.version) || !Array.isArray(value.products) || !Array.isArray(value.reviews)) throw new Error('Выберите резервную копию каталога GadgetCompare.');
      setPendingImport(value);
      setFormError('');
    } catch (err) {
      setNotice(err.message);
    }
  }
  async function importData() {
    setBusy(true);
    setFormError('');
    try {
      const result = await requestAdmin({
        action: 'import',
        products: pendingImport.products,
        reviews: pendingImport.reviews,
        categories: pendingImport.categories || []
      });
      setData(current => ({
        ...current,
        products: result.products,
        reviews: result.reviews
      }));
      await refreshAdmin();
      setPendingImport(null);
      setNotice('Каталог и отзывы импортированы.');
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function migrateLocal() {
    try {
      const snapshot = localStorage.getItem(keys.products);
      const products = snapshot !== null ? read(keys.products, []) : read('gadgetcompare.products', []);
      if (!products.length) {
        setNotice('Локальных товаров для переноса нет.');
        return;
      }
      setPendingImport({
        version: 2,
        products: products.map(p => ({
          ...p,
          id: p.id || identity(p)
        })),
        reviews: []
      });
      setFormError('');
    } catch {
      setNotice('Не удалось прочитать локальные товары.');
    }
  }
  const title = sections.find(([key]) => key === section)?.[2] || 'Админ-панель';
  if (!data) return <PageFrame site={site} view="admin" title="Админ-панель" />;
  const productRows = (trash ? auth?.deletedProducts || [] : data.products).filter(p => (p.name + ' ' + p.brand).toLowerCase().includes(query.toLowerCase())).reverse();
  const reviewRows = (trash ? auth?.deletedReviews || [] : data.reviews).filter(r => (r.author + ' ' + r.message).toLowerCase().includes(query.toLowerCase())).slice().reverse();
  const list = section === 'reviews' ? reviewRows : productRows;
  const currentPage = Math.min(page, Math.max(1, Math.ceil(list.length / 6)));
  const selectedTable = database?.tables.find(t => t.name === table);
  return <PageFrame site={site} view="admin" title="Админ-панель" subtitle="Управление каталогом, отзывами и данными сайта.">
  {auth && !auth.authenticated && <section className="surface section-panel admin-login"><h2>{auth.configured ? 'Вход администратора' : 'Создание пароля администратора'}</h2><form className="review-form" onSubmit={login}><label>Пароль<input type="password" name="password" autoComplete={auth.configured ? 'current-password' : 'new-password'} required minLength={auth.configured ? 1 : 12} maxLength={128} /></label>{formError && <p className="form-error" role="alert">{formError}</p>}<button className="primary" disabled={busy}>{busy ? 'Подождите…' : auth.configured ? 'Войти' : 'Создать пароль и войти'}</button></form></section>}
  {auth?.authenticated && <div className="admin-workspace">
   <aside className="admin-sidebar surface"><p className="eyebrow">УПРАВЛЕНИЕ</p><nav aria-label="Разделы админ-панели">{sections.map(([key, href, label]) => <a key={key} href={href} aria-current={section === key ? 'page' : undefined}>{label}</a>)}</nav><a className="back-to-site" href="/">← Открыть сайт</a><button className="logout-button" onClick={() => setConfirmation({
          type: 'logout',
          title: 'Выйти из админ-панели?',
          message: 'Для следующего изменения каталога потребуется вход.'
        })}>Выйти</button></aside>
   <div className="admin-content"><div className="section-heading"><h2>{title}</h2>{section === 'products' && <button className="primary" onClick={() => setEditor({
            product: null
          })}>Добавить товар</button>}{section === 'categories' && <button className="primary" onClick={() => {
            setCategory({
              name: '',
              profile: 'general'
            });
            setFormError('');
          }}>Добавить категорию</button>}</div>
    {section === 'overview' && <><div className="admin-stats">{[['Товары', data.products.length, 'products'], ['Категории', site.categories.length, 'categories'], ['Отзывы', data.reviews.length, 'reviews']].map(([label, count, path]) => <a className="surface stat-card" href={'/admin/' + path} key={path}><span>{label}</span><strong>{count}</strong><small>Открыть раздел →</small></a>)}</div><section className="surface section-panel"><h3>Быстрые действия</h3><div className="button-row"><a className="button-link primary-link" href="/admin/products?new=1">Добавить товар</a><a className="button-link" href="/admin/reviews">Проверить отзывы</a><a className="button-link" href="/admin/database">Посмотреть структуру БД</a></div></section></>}
    {['products', 'reviews'].includes(section) && <>
     <div className="surface list-toolbar"><label>Поиск<input value={query} placeholder={section === 'products' ? 'Название или бренд' : 'Автор или текст отзыва'} onChange={e => setQuery(e.target.value)} /></label><label>Показывать<select value={trash ? 'deleted' : 'active'} onChange={e => setTrash(e.target.value === 'deleted')}><option value="active">Опубликованные</option><option value="deleted">Корзина</option></select></label><span className="muted">Найдено: {list.length}</span></div>
     <Pagination total={list.length} page={currentPage} size={6} onChange={setPage} />
     {section === 'products' && <section className="surface compact-list">{productRows.slice((currentPage - 1) * 6, currentPage * 6).map(p => <article className="admin-item" key={p.id}><div>{trash ? <strong>{p.name}</strong> : <a href={productUrl(p)}><strong>{p.name}</strong></a>}<p className="muted">{p.category} · {p.brand} · {money(p.price)}</p></div><div className="button-row">{!trash && <button onClick={() => setEditor({
                  product: p
                })}>Редактировать</button>}<button className={trash ? '' : 'danger'} onClick={() => {
                  setFormError('');
                  setConfirmation({
                    title: trash ? 'Восстановить товар?' : 'Удалить товар?',
                    message: trash ? p.name : 'Товар «' + p.name + '» попадёт в корзину. Его можно будет восстановить.',
                    payload: {
                      action: trash ? 'restore' : 'delete',
                      id: p.id
                    },
                    success: trash ? 'Товар восстановлен.' : 'Товар перемещён в корзину.',
                    danger: !trash
                  });
                }}>{trash ? 'Восстановить' : 'Удалить'}</button></div></article>)}</section>}
     {section === 'reviews' && <div className="review-feed">{reviewRows.slice((currentPage - 1) * 6, currentPage * 6).map(review => <ReviewCard key={review.id} review={review} site={site}><div className="moderation-actions"><button className={trash ? '' : 'danger'} onClick={() => {
                  setFormError('');
                  setConfirmation({
                    title: trash ? 'Восстановить отзыв?' : 'Удалить отзыв?',
                    message: trash ? 'Отзыв снова появится на сайте.' : 'Отзыв будет скрыт с сайта и останется в корзине.',
                    payload: {
                      action: 'review',
                      id: review.id,
                      deleted: !trash
                    },
                    success: trash ? 'Отзыв восстановлен.' : 'Отзыв перемещён в корзину.',
                    danger: !trash
                  });
                }}>{trash ? 'Восстановить' : 'Удалить отзыв'}</button></div></ReviewCard>)}</div>}
     {!list.length && <div className="surface empty-state">{trash ? 'Корзина пуста.' : 'Записи не найдены.'}</div>}
    </>}
    {section === 'categories' && <div className="surface compact-list">{auth.categoryDetails.map(c => <article className="admin-item" key={c.id}><div><strong>{c.name}</strong><p className="muted">Устройств: {data.products.filter(p => p.category === c.name).length} · {specificationProfiles.find(([key]) => key === c.spec_profile)?.[1]}</p></div><div className="button-row"><button onClick={() => {
                setCategory({
                  id: c.id,
                  name: c.name,
                  profile: c.spec_profile
                });
                setFormError('');
              }}>Редактировать</button><button className="danger" onClick={() => {
                setFormError('');
                setConfirmation({
                  title: 'Удалить категорию?',
                  message: 'Удаление доступно только для категории без товаров.',
                  payload: {
                    action: 'category-delete',
                    id: c.id
                  },
                  danger: true
                });
              }}>Удалить</button></div></article>)}</div>}
    {section === 'backup' && <div className="backup-grid"><section className="surface section-panel"><h3>Полная база SQLite</h3><p className="muted">Товары, отзывы, аккаунты, избранное и связи в одном файле базы данных.</p><button disabled={busy} className="primary" onClick={downloadDatabase}>Скачать базу SQLite</button></section><section className="surface section-panel"><h3>Обмен каталогом</h3><p className="muted">JSON-копия товаров, категорий и отзывов для переноса между проектами.</p><div className="button-row"><button onClick={downloadJson}>Скачать JSON</button><label className="file-button">Импорт JSON<input type="file" accept=".json,application/json" onChange={chooseImport} /></label></div></section><section className="surface section-panel"><h3>Данные старой версии</h3><p className="muted">Перенос товаров, сохранённых в этом браузере до подключения сервера.</p><button onClick={migrateLocal}>Перенести из браузера</button></section></div>}
    {section === 'database' && (!database ? <div className="surface loading-state">Загрузка структуры…</div> : <section className="surface section-panel database-panel"><div className="database-status"><strong>Проверка целостности: {database.integrity}</strong><span>Ошибок связей: {database.foreignKeyErrors}</span></div><label>Таблица<select value={table} onChange={e => setTable(e.target.value)}>{database.tables.map(t => <option key={t.name} value={t.name}>{t.name} · строк: {t.count}</option>)}</select></label>{selectedTable && <div className="table-scroll"><table><caption>Поля таблицы {selectedTable.name}</caption><thead><tr><th>Поле</th><th>Тип</th><th>Связь</th></tr></thead><tbody>{selectedTable.columns.map(c => <tr key={c.name}><td>{c.name}{c.primary ? ' · PK' : ''}</td><td>{c.type}</td><td>{selectedTable.relations.filter(r => r.column === c.name).map(r => r.table + '.' + r.to).join(', ') || '—'}</td></tr>)}</tbody></table></div>}</section>)}
   </div>
  </div>}
  {auth?.authenticated && editor && <ProductEditor key={editor.product?.id || 'new'} site={site} product={editor.product} onClose={() => setEditor(null)} />}
  {auth?.authenticated && category && <Dialog title={category.id ? 'Редактировать категорию' : 'Новая категория'} busy={busy} onClose={() => setCategory(null)}><form onSubmit={saveCategory}><div className="editor-panel"><label>Название категории<input autoFocus required maxLength={60} value={category.name} onChange={e => setCategory({
              ...category,
              name: e.target.value,
              ...(!category.id ? {
                profile: specificationProfile(e.target.value)
              } : {})
            })} /></label><label>Набор характеристик<select value={category.profile} onChange={e => setCategory({
              ...category,
              profile: e.target.value
            })}>{specificationProfiles.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label></div>{formError && <p role="alert" className="form-error">{formError}</p>}<div className="dialog-actions"><button type="button" disabled={busy} onClick={() => setCategory(null)}>Отмена</button><button className="primary" disabled={busy}>Сохранить категорию</button></div></form></Dialog>}
  {confirmation && <Dialog title={confirmation.title} busy={busy} onClose={() => setConfirmation(null)}><p>{confirmation.message}</p>{formError && <p className="form-error" role="alert">{formError}</p>}<div className="dialog-actions"><button disabled={busy} onClick={() => setConfirmation(null)}>Отмена</button><button disabled={busy} className={confirmation.danger ? 'danger-button' : 'primary'} onClick={() => perform(confirmation)}>{busy ? 'Подождите…' : 'Подтвердить'}</button></div></Dialog>}
  {pendingImport && <Dialog title="Импорт каталога" busy={busy} onClose={() => setPendingImport(null)}><p>Товаров: {pendingImport.products.length}. Отзывов: {pendingImport.reviews.length}. Записи с тем же идентификатором будут обновлены.</p>{formError && <p className="form-error" role="alert">{formError}</p>}<div className="dialog-actions"><button disabled={busy} onClick={() => setPendingImport(null)}>Отмена</button><button disabled={busy} className="primary" onClick={importData}>Импортировать</button></div></Dialog>}
 </PageFrame>;
}

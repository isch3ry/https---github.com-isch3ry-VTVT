'use client';

import { useEffect, useState } from 'react';
import { useSite } from '../components/use-site';
import { PageFrame, Photo, PhotoCredit, VideoReview } from '../components/site-ui';
import { Dialog, Pagination } from '../components/actions';
import { money, productUrl } from '../components/site-utils.mjs';
import { getSpecifications, formatSpecification } from '../../lib/product-specs.mjs';
export default function CatalogScreen({
  favorites = false
}) {
  const site = useSite();
  const {
    data,
    categories,
    categoryProfiles,
    isFavorite,
    toggleFavorite,
    toggleCompare,
    reviewsFor,
    rating
  } = site;
  const [category, setCategory] = useState('Смартфон');
  const [query, setQuery] = useState('');
  const [brand, setBrand] = useState('');
  const [budget, setBudget] = useState('');
  const [specFilters, setSpecFilters] = useState({});
  const [sort, setSort] = useState('name');
  const [ready, setReady] = useState(false);
  const [page, setPage] = useState(1);
  const [filterDraft, setFilterDraft] = useState(null);
  const view = favorites ? 'favorites' : 'catalog';
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem('gadgetcompare.' + view + '.filters') || 'null');
      if (saved && typeof saved === 'object') {
        if (typeof saved.category === 'string') setCategory(saved.category);
        if (typeof saved.query === 'string') setQuery(saved.query);
        if (typeof saved.brand === 'string') setBrand(saved.brand);
        if (typeof saved.budget === 'string') setBudget(saved.budget);
        if (typeof saved.sort === 'string') setSort(saved.sort);
        if (saved.specFilters && typeof saved.specFilters === 'object' && !Array.isArray(saved.specFilters)) setSpecFilters(Object.fromEntries(Object.entries(saved.specFilters).filter(([, value]) => typeof value === 'string')));
      }
    } catch {}
    setReady(true);
  }, [view]);
  useEffect(() => {
    if (!ready) return;
    try {
      sessionStorage.setItem('gadgetcompare.' + view + '.filters', JSON.stringify({
        category,
        query,
        brand,
        budget,
        specFilters,
        sort
      }));
    } catch {}
  }, [ready, view, category, query, brand, budget, specFilters, sort]);
  useEffect(() => {
    setPage(1);
  }, [category, query, brand, budget, specFilters, sort]);
  useEffect(() => {
    if (ready && categories.length && !categories.includes(category)) {
      setCategory(categories[0]);
      setBrand('');
      setSpecFilters({});
    }
  }, [categories, category, ready]);
  function chooseCategory(name) {
    setCategory(name);
    setBrand('');
    setBudget('');
    setSpecFilters({});
    setSort('name');
  }
  function reset() {
    setQuery('');
    setBrand('');
    setBudget('');
    setSpecFilters({});
    setSort('name');
  }
  if (!data) return <PageFrame site={site} view={view} title={favorites ? 'Избранное' : 'Каталог устройств'} />;
  const fields = getSpecifications(category, categoryProfiles);
  const categoryProducts = data.products.filter(p => p.category === category);
  const brands = [...new Set(categoryProducts.map(p => p.brand))].sort((a, b) => a.localeCompare(b, 'ru'));
  const options = field => [...new Set(categoryProducts.map(p => p[field.key]).filter(v => v != null && v !== ''))].sort((a, b) => field.type === 'number' ? a - b : String(a).localeCompare(String(b), 'ru'));
  const visible = categoryProducts.filter(p => (!favorites || isFavorite(p)) && (!query || (p.name + ' ' + p.brand + ' ' + (p.processor || '')).toLowerCase().includes(query.trim().toLowerCase())) && (!brand || p.brand === brand) && (!budget || p.price <= Number(budget)) && fields.every(field => !specFilters[field.key] || p[field.key] != null && p[field.key] !== '' && (field.type === 'number' ? p[field.key] >= Number(specFilters[field.key]) : String(p[field.key]) === specFilters[field.key]))).sort((a, b) => {
    if (sort === 'price-asc') return a.price - b.price;
    if (sort === 'price-desc') return b.price - a.price;
    if (sort === 'rating') return Number(rating(b) || 0) - Number(rating(a) || 0);
    if (sort.startsWith('spec:')) {
      const key = sort.slice(5);
      if (a[key] == null) return b[key] == null ? 0 : 1;
      if (b[key] == null) return -1;
      return b[key] - a[key];
    }
    return a.name.localeCompare(b.name, 'ru');
  });
  const currentPage = Math.min(page, Math.max(1, Math.ceil(visible.length / 9)));
  const filterCount = Number(Boolean(brand)) + Number(Boolean(budget)) + Object.values(specFilters).filter(Boolean).length;
  return <PageFrame site={site} view={view} title={favorites ? 'Избранное' : 'Найдите своё устройство'} subtitle={favorites ? 'Сохранённые устройства для ваших задач.' : 'Характеристики, сравнение и опыт владельцев.'}>
  <div className="category-tabs" aria-label="Категория">{categories.map(name => <button key={name} aria-pressed={category === name} onClick={() => chooseCategory(name)}>{name === 'Смартфон' ? 'Смартфоны' : name === 'Планшет' ? 'Планшеты' : name}</button>)}</div>
  <div className="surface catalog-command-bar">
   <label className="catalog-search">Поиск<input value={query} onChange={e => setQuery(e.target.value)} placeholder="Модель, бренд или процессор" /></label>
   <button onClick={() => setFilterDraft({
        brand,
        budget,
        specFilters: {
          ...specFilters
        }
      })}>Фильтры{filterCount ? ' · ' + filterCount : ''}</button>
   <button onClick={reset}>Сбросить</button>
   <label>Сортировка<select value={sort} onChange={e => setSort(e.target.value)}><option value="name">По названию</option><option value="price-asc">Сначала дешевле</option><option value="price-desc">Сначала дороже</option><option value="rating">Выше оценка</option>{fields.filter(f => f.type === 'number').map(f => <option key={f.key} value={'spec:' + f.key}>{f.label} ↓</option>)}</select></label>
  </div>
  <div className="list-summary"><span className="muted">Найдено устройств: {visible.length}</span><Pagination total={visible.length} page={currentPage} size={9} onChange={setPage} /></div>
  <section className="product-grid wide-catalog" aria-label="Каталог">{visible.slice((currentPage - 1) * 9, currentPage * 9).map(product => <article key={product.id} className="product-card">
   <a className="photo-link" href={productUrl(product)}><Photo product={product} /></a>
   <div className="card-content"><PhotoCredit product={product} /><div className="eyebrow">{product.category} · {product.brand}</div><h2><a href={productUrl(product)}>{product.name}</a></h2>
    <p className="muted">{getSpecifications(product.category, categoryProfiles).filter(f => product[f.key] != null && product[f.key] !== '').slice(0, 3).map(f => formatSpecification(product, f)).join(' · ') || 'Характеристики не заполнены'}</p>
    <p className="rating">{rating(product) ? '★ ' + rating(product) + ' · Отзывов: ' + reviewsFor(product).length : 'Пока без отзывов'}</p><strong className="price">{money(product.price)}</strong>
    <div className="card-actions"><button className="primary" onClick={() => toggleCompare(product)}>{data.comparison.includes(product.id) ? 'Убрать' : 'Сравнить'}</button><button className="icon-button" aria-label={'Избранное — ' + product.name} aria-pressed={isFavorite(product)} onClick={() => toggleFavorite(product)}>{isFavorite(product) ? '♥' : '♡'}</button><a className="details-link" href={productUrl(product)}>Подробнее →</a><VideoReview product={product} /></div>
   </div>
  </article>)}</section>
  {!visible.length && <div className="surface empty-state"><p>Устройства не найдены.</p><button onClick={reset}>Сбросить фильтры</button></div>}
  {filterDraft && <Dialog wide title={'Фильтры · ' + category} onClose={() => setFilterDraft(null)}><form onSubmit={event => {
        event.preventDefault();
        setBrand(filterDraft.brand);
        setBudget(filterDraft.budget);
        setSpecFilters(filterDraft.specFilters);
        setFilterDraft(null);
      }}>
   <div className="editor-grid filter-fields"><label>Бренд<select value={filterDraft.brand} onChange={e => setFilterDraft({
              ...filterDraft,
              brand: e.target.value
            })}><option value="">Любой бренд</option>{brands.map(name => <option key={name}>{name}</option>)}</select></label>
    <label>Цена до, ₸<input type="number" min="0" value={filterDraft.budget} onChange={e => setFilterDraft({
              ...filterDraft,
              budget: e.target.value
            })} /></label>
    {fields.map(field => <label key={field.key}>{field.label}{field.type === 'number' ? ' от' : ''}<select value={filterDraft.specFilters[field.key] || ''} onChange={e => setFilterDraft({
              ...filterDraft,
              specFilters: {
                ...filterDraft.specFilters,
                [field.key]: e.target.value
              }
            })}><option value="">Любое значение</option>{options(field).map(value => <option key={value} value={value}>{value}{field.unit || ''}</option>)}</select></label>)}
   </div><div className="dialog-actions"><button type="button" onClick={() => setFilterDraft({
            brand: '',
            budget: '',
            specFilters: {}
          })}>Сбросить</button><button className="primary">Применить фильтры</button></div>
  </form></Dialog>}
 </PageFrame>;
}

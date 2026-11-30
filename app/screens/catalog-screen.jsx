'use client';
import { useState, useEffect } from 'react';
import { useSite } from '../components/use-site';
import { PageFrame, Photo, PhotoCredit, VideoReview } from '../components/site-ui';
import { identity, money, productUrl } from '../components/site-utils.mjs';
import { getSpecifications, formatSpecification } from '../../lib/product-specs.mjs';
export default function CatalogScreen({ favorites = false }) {
  const view = favorites ? 'favorites' : 'catalog';
  const site = useSite();
  const {data, categories, toggleFavorite, toggleCompare, reviewsFor, rating} = site;
  const [category, setCategory] = useState('Смартфон');
  const [query, setQuery] = useState('');
  const [brand, setBrand] = useState('');
  const [budget, setBudget] = useState('');
  const [specFilters, setSpecFilters] = useState({});
  const [sort, setSort] = useState('name');
  const [filtersReady, setFiltersReady] = useState(false);

  useEffect(() => {
    if (view !== 'catalog') return;
    try {
      const saved = JSON.parse(sessionStorage.getItem('gadgetcompare.catalog.filters') || 'null');
      if (saved && typeof saved === 'object') {
        if (typeof saved.category === 'string') setCategory(saved.category);
        if (typeof saved.query === 'string') setQuery(saved.query);
        if (typeof saved.brand === 'string') setBrand(saved.brand);
        if (typeof saved.budget === 'string') setBudget(saved.budget);
        if (typeof saved.sort === 'string') setSort(saved.sort);
        if (saved.specFilters && typeof saved.specFilters === 'object' && !Array.isArray(saved.specFilters)) {
          setSpecFilters(Object.fromEntries(Object.entries(saved.specFilters).filter(([, value]) => typeof value === 'string')));
        }
      }
    } catch {
      // Недоступное хранилище оставляет фильтры текущего посещения рабочими.
    }
    setFiltersReady(true);
  }, [view]);

  useEffect(() => {
    if (view !== 'catalog' || !filtersReady) return;
    try {
      sessionStorage.setItem('gadgetcompare.catalog.filters', JSON.stringify({ category, query, brand, budget, specFilters, sort }));
    } catch {
      // Сайт продолжает фильтровать каталог при заполненном хранилище.
    }
  }, [view, filtersReady, category, query, brand, budget, specFilters, sort]);

  function chooseCategory(value) {
    setCategory(value);
    setBrand(''); setSpecFilters({}); setSort('name');
  }

  function card(product) {
    const score = rating(product);
    return <article className="product-card" key={product.id}>
      <a className="photo-link" href={productUrl(product)}><Photo product={product} /></a>
      <div className="card-content">
        <PhotoCredit product={product} />
        <div className="eyebrow">{product.category} · {product.brand}</div>
        <h2><a href={productUrl(product)}>{product.name}</a></h2>
        <p className="muted">{getSpecifications(product.category).filter((field) => product[field.key] != null && product[field.key] !== '').slice(0, 3).map((field) => formatSpecification(product, field)).join(' · ') || 'Характеристики не заполнены'}</p>
        <p className="rating">{score ? '★ ' + score + ' · ' + reviewsFor(product).length + ' отзывов' : 'Пока без отзывов'}</p>
        <strong className="price">{money(product.price)}</strong>
        <div className="card-actions">
          <button className="primary" onClick={() => toggleCompare(product)}>{data.comparison.includes(product.id) ? 'Убрать' : 'Сравнить'}</button>
          <button className="icon-button" aria-label={'Избранное — ' + product.name} aria-pressed={data.favorites.includes(product.name)} onClick={() => toggleFavorite(product)}>{data.favorites.includes(product.name) ? '♥' : '♡'}</button>
          <a className="details-link" href={productUrl(product)}>Подробнее →</a>
          <VideoReview product={product} />
        </div>
      </div>
    </article>;
  }
  if (!data) return <PageFrame site={site} view={view} title={favorites ? 'Избранное' : 'Каталог устройств'} />;
  const categoryProducts = data.products.filter((p) => p.category === category);
  const brands = [...new Set(categoryProducts.map((p) => p.brand))].sort();
  const categorySpecs = getSpecifications(category);
  const filterOptions = (field) => [...new Set(categoryProducts.map((p) => p[field.key]).filter((value) => value != null && value !== ''))]
    .sort((a, b) => field.type === 'number' ? a - b : String(a).localeCompare(String(b), 'ru'));
  const visible = data.products.filter((p) =>
    p.category === category && (view !== 'favorites' || data.favorites.includes(p.name)) &&
    (!query || (p.name + ' ' + p.brand + ' ' + (p.processor || '')).toLowerCase().includes(query.toLowerCase())) &&
    (!brand || p.brand === brand) && (!budget || p.price <= Number(budget)) &&
    categorySpecs.every((field) => {
      const value = specFilters[field.key];
      if (!value) return true;
      if (p[field.key] == null || p[field.key] === '') return false;
      return field.type === 'number' ? p[field.key] >= Number(value) : String(p[field.key]) === value;
    })
  ).sort((a, b) => {
    if (sort === 'price-asc') return (a.price ?? Infinity) - (b.price ?? Infinity);
    if (sort === 'price-desc') return (b.price ?? -Infinity) - (a.price ?? -Infinity);
    if (sort.startsWith('spec:')) {
      const key = sort.slice(5);
      if (a[key] == null || a[key] === '') return b[key] == null || b[key] === '' ? 0 : 1;
      if (b[key] == null || b[key] === '') return -1;
      return b[key] - a[key];
    }
    if (sort === 'rating') return Number(rating(b) || 0) - Number(rating(a) || 0);
    return a.name.localeCompare(b.name, 'ru');
  });
  return <PageFrame site={site} view={view} title={favorites ? 'Избранное' : 'Найдите своё устройство'} subtitle={favorites ? 'Модели, которые вы сохранили для себя.' : 'Сравните характеристики и выберите технику под свои задачи.'}>

        {<div className="category-tabs" aria-label="Категория">{categories.map((name) => <button key={name} aria-pressed={category === name} onClick={() => chooseCategory(name)}>{name === 'Смартфон' ? 'Смартфоны' : name === 'Планшет' ? 'Планшеты' : name}</button>)}</div>}
        <div className="catalog-layout"><aside className="surface filters-panel">
          <h2>Подобрать устройство</h2>
          <label>Поиск<input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Название или процессор" /></label>
          <label>Бренд<select value={brand} onChange={(e) => setBrand(e.target.value)}><option value="">Любой бренд</option>{(view === 'favorites' ? [...new Set(data.products.map((p) => p.brand))] : brands).map((name) => <option key={name}>{name}</option>)}</select></label>
          <label>Цена до, ₸<input type="number" min="0" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="Без ограничения" /></label>
          {categorySpecs.map((field) => <label key={field.key}>{field.label}{field.type === 'number' ? ' от' : ''}
            <select value={specFilters[field.key] || ''} onChange={(e) => setSpecFilters({ ...specFilters, [field.key]: e.target.value })}>
              <option value="">Любое значение</option>
              {filterOptions(field).map((value) => <option key={value} value={value}>{value}{field.unit || ''}</option>)}
            </select>
          </label>)}
          <button onClick={() => { setQuery(''); setBrand(''); setBudget(''); setSpecFilters({}); setSort('name'); }}>Сбросить фильтры</button>
        </aside><section aria-label="Каталог"><div className="catalog-toolbar"><span className="muted">Найдено устройств · {visible.length}</span><label>Сортировка<select value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="name">По названию</option><option value="price-asc">Сначала дешевле</option><option value="price-desc">Сначала дороже</option>{categorySpecs.filter((field) => field.type === 'number').map((field) => <option key={field.key} value={'spec:' + field.key}>{field.label} ↓</option>)}<option value="rating">Выше оценка</option>
        </select></label></div><div className="product-grid">{visible.map(card)}</div>{!visible.length && <div className="empty-state">Устройств пока нет. Измените фильтры или добавьте модели в избранное.</div>}</section></div>
      
</PageFrame>;
}

'use client';

import { useEffect, useState } from 'react';
import { useSite } from '../components/use-site';
import { PageFrame, Photo, PhotoCredit, VideoReview, ReviewCard } from '../components/site-ui';
import { Dialog, Tabs, Pagination } from '../components/actions';
import { money, decodeId, publishReviews } from '../components/site-utils.mjs';
import { getSpecifications, formatSpecification } from '../../lib/product-specs.mjs';
import { matchesProductId } from '../../lib/product-paths.mjs';
export default function ProductScreen({
  routeId
}) {
  const site = useSite();
  const {
    data,
    account,
    reviewsFor,
    rating,
    toggleFavorite,
    toggleCompare,
    isFavorite,
    setData,
    setNotice
  } = site;
  const [tab, setTab] = useState('overview');
  const [writing, setWriting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (['overview', 'specs', 'reviews'].includes(params.get('tab'))) setTab(params.get('tab'));
    if (params.get('write') === '1') {
      setWriting(true);
      // Consume the one-time action so reloading does not reopen a submitted form.
      params.delete('write');
      window.history.replaceState(window.history.state, '', window.location.pathname + (params.size ? '?' + params.toString() : ''));
    }
  }, [routeId]);
  const product = data?.products.find(p => matchesProductId(p, decodeId(routeId)));
  async function submitReview(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const author = account.user?.name || fields.get('author').trim();
    const message = fields.get('message').trim();
    if (!author || !message) {
      setError('Заполните имя и отзыв.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const reviews = await publishReviews([{
        id: crypto.randomUUID(),
        device: product.id,
        author,
        message,
        rating: Number(fields.get('rating')),
        createdAt: new Date().toISOString()
      }], Boolean(account.user));
      setData(current => ({
        ...current,
        reviews
      }));
      setWriting(false);
      setTab('reviews');
      setNotice('Отзыв опубликован.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const reviews = product ? reviewsFor(product).slice().reverse() : [];
  return <PageFrame site={site} view="product" title={product?.name || 'Устройство'}>
  {!product ? <div className="surface empty-state">Устройство не найдено. <a href="/">Открыть каталог</a></div> : <>
   <div className="product-navigation"><a href="/">← В каталог</a><VideoReview product={product} /></div>
   <Tabs label="Разделы устройства" value={tab} onChange={setTab} items={[['overview', 'Обзор'], ['specs', 'Характеристики'], ['reviews', 'Отзывы (' + reviews.length + ')']]} />
   <div role="tabpanel">
    {tab === 'overview' && <section className="surface product-hero"><div><div className="hero-photo"><Photo product={product} /></div><PhotoCredit product={product} /></div><div><p className="eyebrow">{product.category} · {product.brand}</p><h2>{product.name}</h2><p className="rating">{rating(product) ? '★ ' + rating(product) + ' · Отзывов: ' + reviews.length : 'Оценок пока нет'}</p><p className="hero-price">{money(product.price)}</p><p className="description">{product.details || 'Изучите характеристики и отзывы владельцев.'}</p><div className="button-row"><button className="primary" onClick={() => toggleCompare(product)}>{data.comparison.includes(product.id) ? 'Убрать из сравнения' : 'К сравнению'}</button><button onClick={() => toggleFavorite(product)}>{isFavorite(product) ? '♥ В избранном' : '♡ В избранное'}</button><button onClick={() => setTab('specs')}>Все характеристики</button><button onClick={() => {
                setError('');
                setWriting(true);
              }}>Написать отзыв</button></div></div></section>}
    {tab === 'specs' && <section className="surface section-panel"><h2>Характеристики</h2><dl className="spec-list">{getSpecifications(product.category, site.categoryProfiles).map(field => <div key={field.key}><dt>{field.label}</dt><dd>{formatSpecification(product, field)}</dd></div>)}</dl></section>}
    {tab === 'reviews' && <section className="surface section-panel"><div className="section-heading"><h2>Отзывы владельцев</h2><button className="primary" onClick={() => {
              setError('');
              setWriting(true);
            }}>Написать отзыв</button></div><Pagination total={reviews.length} page={page} size={5} onChange={setPage} /><div className="review-feed">{reviews.slice((page - 1) * 5, page * 5).map(review => <ReviewCard key={review.id} review={review} site={site} />)}</div>{!reviews.length && <p className="muted">Пока нет отзывов. Поделитесь первым опытом использования.</p>}</section>}
   </div>
   {writing && <Dialog title={'Отзыв о ' + product.name} busy={busy} onClose={() => setWriting(false)}><form onSubmit={submitReview} className="dialog-form">{account.user ? <p>Вы публикуете отзыв как <strong>{account.user.name}</strong></p> : <label>Имя<input autoFocus name="author" required maxLength={40} /></label>}<label>Оценка<select name="rating" required defaultValue=""><option value="" disabled>Выберите оценку</option>{[5, 4, 3, 2, 1].map(value => <option key={value} value={value}>{value} из 5</option>)}</select></label><label>Опыт использования<textarea name="message" required rows={5} maxLength={1000} /></label>{error && <p className="form-error" role="alert">{error}</p>}<div className="dialog-actions"><button type="button" disabled={busy} onClick={() => setWriting(false)}>Отмена</button><button className="primary" disabled={busy}>{busy ? 'Публикуем…' : 'Опубликовать отзыв'}</button></div></form></Dialog>}
  </>}
 </PageFrame>;
}

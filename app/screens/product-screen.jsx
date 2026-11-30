'use client';
import { useState } from 'react';
import { useSite } from '../components/use-site';
import { PageFrame, Photo, PhotoCredit, VideoReview, ReviewCard } from '../components/site-ui';
import { identity, money, decodeId, publishReviews } from '../components/site-utils.mjs';
import { getSpecifications, formatSpecification } from '../../lib/product-specs.mjs';
export default function ProductScreen({ routeId }) {
  const site = useSite();
  const { data, setData, setNotice, reviewsFor, rating, toggleFavorite, toggleCompare, account, isFavorite } = site;
  const [sendingReview, setSendingReview] = useState(false);
  const reviewCard = (review) => <ReviewCard key={review.id} review={review} site={site} />;
  async function submitReview(event, product) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const author = account.user?.name || values.get('author').trim();
    const message = values.get('message').trim();
    if (!author || !message) { setNotice('Заполните имя и текст отзыва.'); return; }
    const review = {
      id: crypto.randomUUID(), device: product.id, author, message,
      rating: Number(values.get('rating')), createdAt: new Date().toISOString(),
    };
    setSendingReview(true);
    try {
      const reviews = await publishReviews([review], Boolean(account.user));
      setData((current) => ({ ...current, reviews }));
      form.reset();
      setNotice('Отзыв опубликован.');
    } catch (error) { setNotice(error.message); }
    finally { setSendingReview(false); }
  }
  const product = data?.products.find((p) => p.id === decodeId(routeId) || identity(p) === decodeId(routeId));
  return <PageFrame site={site} view='product' title={product?.name || 'Устройство'}>{!product ? <div className="empty-state">Товар не найден. <a href="/">Вернуться в каталог</a></div> : <>
        <a className="back-link" href="/">← В каталог</a>
        <section className="product-hero surface"><div><div className="hero-photo"><Photo product={product} /></div><PhotoCredit product={product} /></div><div><p className="eyebrow">{product.category} · {product.brand}</p><h2>{product.name}</h2><p className="rating">{rating(product) ? '★ ' + rating(product) : 'Оценок пока нет'}</p><p className="hero-price">{money(product.price)}</p><p className="description">{product.details || 'Характеристики устройства представлены ниже.'}</p><div className="button-row"><button className="primary" onClick={() => toggleCompare(product)}>{data.comparison.includes(product.id) ? 'Убрать из сравнения' : 'К сравнению'}</button><button onClick={() => toggleFavorite(product)}>{isFavorite(product) ? '♥ В избранном' : '♡ В избранное'}</button><a href="#product-reviews">Читать отзывы</a><VideoReview product={product} /></div></div></section>
        <section className="surface section-panel"><h2>Характеристики</h2><dl className="spec-list">{getSpecifications(product.category).map((field) => <div key={field.key}><dt>{field.label}</dt><dd>{formatSpecification(product, field)}</dd></div>)}</dl></section>
        <section id="product-reviews" className="section-panel surface"><h2>Отзывы владельцев · {reviewsFor(product).length}</h2><div className="reviews-layout"><div className="review-feed">{reviewsFor(product).slice().reverse().map(reviewCard)}{!reviewsFor(product).length && <p className="muted">Поделитесь первым опытом использования этой модели.</p>}</div><form className="review-form" onSubmit={(e) => submitReview(e, product)}><h3>Ваш отзыв</h3>{account.user ? <p className="review-author">Вы публикуете отзыв как <strong>{account.user.name}</strong></p> : <label>Имя<input name="author" required maxLength="40" /></label>}<label>Оценка<select name="rating" required defaultValue=""><option value="" disabled>Выберите оценку</option>{[5,4,3,2,1].map((v) => <option key={v} value={v}>{v} из 5</option>)}</select></label><label>Опыт использования<textarea name="message" rows="5" required maxLength="1000" /></label><button disabled={sendingReview} className="primary">{sendingReview ? 'Публикуем…' : 'Опубликовать отзыв'}</button></form></div></section>
      </>}</PageFrame>;
}


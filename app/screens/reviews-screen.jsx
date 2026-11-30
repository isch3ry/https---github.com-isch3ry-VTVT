'use client';
import { useState } from 'react';
import { useSite } from '../components/use-site';
import { PageFrame, ReviewCard } from '../components/site-ui';
import { identity } from '../components/site-utils.mjs';
export default function ReviewsScreen() {
  const site = useSite();
  const { data } = site;
  const [reviewFilter, setReviewFilter] = useState('');
  const reviewCard = (review) => <ReviewCard key={review.id} review={review} site={site} />;
  if (!data) return <PageFrame site={site} view="reviews" title="Отзывы владельцев" />;
  const visibleReviews = data.reviews.filter((review) => !reviewFilter || review.device === reviewFilter);
  return <PageFrame site={site} view="reviews" title="Отзывы владельцев" subtitle="Реальный опыт использования вашей техники.">
    <div className="surface reviews-toolbar"><label>Устройство<select value={reviewFilter} onChange={(e) => setReviewFilter(e.target.value)}><option value="">Все модели</option>{data.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><span className="muted">Отзывов: {visibleReviews.length}</span></div>
    <div className="review-feed public-review-feed">{visibleReviews.slice().reverse().map(reviewCard)}</div>
    {!visibleReviews.length && <div className="surface empty-state">Отзывов пока нет. Откройте устройство в каталоге и поделитесь опытом. <a href="/">В каталог →</a></div>}
  </PageFrame>;
}

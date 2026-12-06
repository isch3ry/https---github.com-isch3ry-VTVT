'use client';

import { useState } from 'react';
import { useSite } from '../components/use-site';
import { PageFrame, ReviewCard } from '../components/site-ui';
import { Dialog, Pagination } from '../components/actions';
import { productUrl } from '../components/site-utils.mjs';
export default function ReviewsScreen() {
  const site = useSite();
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(1);
  const [choosing, setChoosing] = useState(false);
  const [device, setDevice] = useState('');
  const data = site.data;
  const reviews = data?.reviews.filter(r => !filter || r.device === filter).slice().reverse() || [];
  const currentPage = Math.min(page, Math.max(1, Math.ceil(reviews.length / 6)));
  return <PageFrame site={site} view="reviews" title="Отзывы владельцев" subtitle="Опыт использования устройств от пользователей сайта.">
  {data && <><div className="surface list-toolbar"><label>Устройство<select value={filter} onChange={e => {
            setFilter(e.target.value);
            setPage(1);
          }}><option value="">Все модели</option>{data.products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><span className="muted">Отзывов: {reviews.length}</span><button className="primary" onClick={() => {
          setDevice(filter || data.products[0]?.id || '');
          setChoosing(true);
        }}>Написать отзыв</button></div><Pagination total={reviews.length} page={currentPage} size={6} onChange={setPage} /><div className="review-feed public-review-feed">{reviews.slice((currentPage - 1) * 6, currentPage * 6).map(review => <ReviewCard key={review.id} review={review} site={site} />)}</div>{!reviews.length && <div className="surface empty-state">Отзывов пока нет. Поделитесь опытом использования.</div>}
  {choosing && <Dialog title="Выберите устройство" onClose={() => setChoosing(false)}><form className="dialog-form" onSubmit={e => {
          e.preventDefault();
          const p = data.products.find(p => p.id === device);
          if (p) window.location.assign(productUrl(p) + '?tab=reviews&write=1');
        }}><label>Устройство<select value={device} required onChange={e => setDevice(e.target.value)}><option value="" disabled>Выберите модель</option>{data.products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><div className="dialog-actions"><button type="button" onClick={() => setChoosing(false)}>Отмена</button><button className="primary" disabled={!device}>Продолжить</button></div></form></Dialog>}</>}
 </PageFrame>;
}

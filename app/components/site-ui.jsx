'use client';
import { useEffect, useState } from 'react';
import { youtubeVideoUrl, reviewLink, publicHttpsUrl } from '../../lib/product-media.mjs';
import { safeImage, identity, productUrl } from './site-utils.mjs';
export function Photo({ product }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [product.image]);
  return safeImage(product.image) && !failed
    ? <img className="device-photo" src={product.image} alt={product.name} onError={() => setFailed(true)} />
    : <div className="photo-empty"><span aria-hidden="true">▯</span><small>Фото пока нет</small></div>;
}
export function VideoReview({ product }) {
  return <a className="video-review-link" href={reviewLink(product)} target="_blank" rel="noopener noreferrer">
    <span aria-hidden="true">▶</span>{youtubeVideoUrl(product.videoUrl) ? 'Видеообзор на YouTube' : 'Найти обзоры на YouTube'}
  </a>;
}
export function PhotoCredit({ product }) {
  if (!product.imageSource || !publicHttpsUrl(product.imageSource)) return null;
  return <div className="photo-credit">Фото: {product.imageAuthor || 'Wikimedia Commons'} · <a href={product.imageSource} target="_blank" rel="noopener noreferrer">Источник</a>
    {product.imageLicense && <> · {publicHttpsUrl(product.imageLicenseUrl) ? <a href={product.imageLicenseUrl} target="_blank" rel="noopener noreferrer">{product.imageLicense}</a> : product.imageLicense}</>}
  </div>;
}
export function ReviewCard({ review, site, children }) {
    const { data } = site;
    const product = data.products.find((p) => p.id === review.device || identity(p) === review.device);
    return <article className="review-card" >
      <div className="review-meta"><strong>{review.author}</strong><span className="rating">{'★'.repeat(Number(review.rating))} · {review.rating}/5</span></div>
      {product && <a className="muted" href={productUrl(product)}>{product.name}</a>}
      <p>{review.message}</p>
      {review.createdAt && <time className="muted" dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString('ru-RU')}</time>}
      {children}
    </article>;
  }

export function PageFrame({ site, view, title, subtitle, children }) {
  const { data, notice, setNotice, error, theme, toggleTheme, account } = site;
  const comparisonCount = data?.comparison.length || 0;
  const links = [['/', 'Каталог', 'catalog'], ['/compare', 'Сравнение', 'compare'], ['/reviews', 'Отзывы владельцев', 'reviews'], ['/favorites', 'Избранное', 'favorites'], ['/admin', 'Админ-панель', 'admin']];
  return <div className={'gc-app view-' + view}>
    <header className="gc-header"><div className="gc-shell header-row">
      <a className="logo" href="/"><span>G</span>GadgetCompare</a>
      <nav aria-label="Основная навигация">{links.map(([href,label,key]) => <a key={key} href={href} aria-current={view === key ? 'page' : undefined}>{label}{key === 'compare' && <span className="nav-count">{comparisonCount}</span>}</a>)}</nav>
      <a className="account-link" href={account.user ? '/account' : '/login'}>{account.user ? 'Личный кабинет' : 'Войти'}</a>
      <button className="theme-button" onClick={toggleTheme} aria-label="Переключить тему">{theme === 'light' ? '◐ Тёмная' : '◑ Светлая'}</button>
    </div></header>
    <main className="gc-shell gc-main">
      <div className="page-heading"><div><h1>{title}</h1>{subtitle && <p className="muted">{subtitle}</p>}</div>{view === 'catalog' && <a className="heading-link" href="/compare">Перейти к сравнению →</a>}</div>
      {notice && <div className="notice" role="status">{notice}<button aria-label="Закрыть сообщение" onClick={() => setNotice('')}>×</button></div>}
      {!data ? <div className="surface loading-state" role="status">{error || 'Загружаем каталог…'}</div> : children}
    </main>
    <footer className="gc-shell gc-footer"><a className="logo" href="/">GadgetCompare</a><p>Характеристики, сравнение и опыт владельцев.</p><a href="/reviews">Отзывы о технике →</a></footer>
  </div>;
}


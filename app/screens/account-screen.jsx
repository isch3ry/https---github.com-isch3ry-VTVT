'use client';

import { useEffect, useState } from 'react';
import { useSite } from '../components/use-site';
import { PageFrame, Photo, ReviewCard } from '../components/site-ui';
import { Dialog, Tabs, Pagination } from '../components/actions';
import { changeAccount, keys, read, money, productUrl } from '../components/site-utils.mjs';
export default function AccountScreen() {
  const site = useSite();
  const {
    data,
    setData,
    account,
    setAccount,
    setNotice,
    toggleFavorite
  } = site;
  const [tab, setTab] = useState('profile');
  const [name, setName] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [reviewEdit, setReviewEdit] = useState(null);
  const [reviewDelete, setReviewDelete] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [guestFavorites, setGuestFavorites] = useState([]);
  const [page, setPage] = useState(1);
  useEffect(() => {
    setPage(1);
  }, [tab]);
  useEffect(() => {
    try {
      setGuestFavorites(read(keys.favorites, []));
    } catch {}
  }, []);
  async function logout() {
    setBusy(true);
    setError('');
    try {
      await changeAccount({
        action: 'logout'
      });
      window.location.assign('/login');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  async function saveName(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await changeAccount({
        action: 'profile',
        name
      });
      setAccount(result);
      setEditingName(false);
      setNotice('Имя сохранено.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function importFavorites() {
    setBusy(true);
    try {
      const productIds = data.products.filter(p => guestFavorites.includes(p.name)).map(p => p.id);
      const result = await changeAccount({
        action: 'import-favorites',
        productIds
      });
      setAccount(result);
      setData(current => ({
        ...current,
        favorites: current.products.filter(p => result.favoriteIds.includes(p.id)).map(p => p.name)
      }));
      setNotice('Избранное добавлено в аккаунт.');
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function updateReview(event, deleted = false) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const payload = deleted ? {
        id: reviewDelete.id,
        action: 'delete'
      } : {
        id: reviewEdit.id,
        action: 'edit',
        rating: Number(reviewEdit.rating),
        message: reviewEdit.message
      };
      const response = await fetch('/api/reviews', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setData(current => ({
        ...current,
        reviews: result
      }));
      setReviewEdit(null);
      setReviewDelete(null);
      setNotice(deleted ? 'Отзыв удалён.' : 'Отзыв обновлён.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const favorites = data?.products.filter(p => account.favoriteIds.includes(p.id)) || [];
  const reviews = data?.reviews.filter(r => r.userId && r.userId === account.user?.id).slice().reverse() || [];
  const list = tab === 'reviews' ? reviews : favorites;
  const currentPage = Math.min(page, Math.max(1, Math.ceil(list.length / 6)));
  const guestCount = data?.products.filter(p => guestFavorites.includes(p.name) && !account.favoriteIds.includes(p.id)).length || 0;
  return <PageFrame site={site} view="account" title="Личный кабинет" subtitle={account.user ? 'Здравствуйте, ' + account.user.name + '.' : 'Войдите, чтобы открыть свой профиль.'}>
  {!account.user ? <section className="surface account-guest"><h2>Ваш аккаунт GadgetCompare</h2><p className="muted">Сохраняйте устройства и делитесь опытом использования.</p><div className="button-row"><a className="button-link primary-link" href="/login">Войти</a><a className="button-link" href="/register">Создать аккаунт</a></div></section> : <>
   <Tabs label="Разделы личного кабинета" value={tab} onChange={setTab} items={[['profile', 'Профиль'], ['favorites', 'Избранное (' + favorites.length + ')'], ['reviews', 'Мои отзывы (' + reviews.length + ')']]} />
   <div role="tabpanel">
    {tab === 'profile' && <div className="account-layout"><section className="surface profile-card"><div className="profile-avatar" aria-hidden="true">{account.user.name.slice(0, 1).toUpperCase()}</div><h2>{account.user.name}</h2><p className="muted profile-email">{account.user.email}</p><p className="muted">На сайте с {new Date(account.user.created_at).toLocaleDateString('ru-RU')}</p></section><section className="surface profile-settings"><h2>Профиль</h2><dl className="spec-list"><div><dt>Имя</dt><dd>{account.user.name}</dd></div><div><dt>Электронная почта</dt><dd className="profile-email">{account.user.email}</dd></div></dl><div className="button-row profile-actions"><button className="primary" onClick={() => {
                setName(account.user.name);
                setError('');
                setEditingName(true);
              }}>Изменить имя</button><button onClick={() => {
                setError('');
                setLogoutOpen(true);
              }}>Выйти из аккаунта</button></div><div className="account-stat-links"><button onClick={() => setTab('favorites')}><strong>{favorites.length}</strong>В избранном</button><button onClick={() => setTab('reviews')}><strong>{reviews.length}</strong>Мои отзывы</button></div></section></div>}
    {tab === 'favorites' && <section className="surface section-panel"><div className="section-heading"><h2>Мои устройства</h2><a href="/">Добавить из каталога →</a></div>{guestCount > 0 && <div className="guest-favorites-note"><p>В браузере есть ещё устройств: {guestCount}.</p><button disabled={busy} onClick={importFavorites}>Добавить их в аккаунт</button></div>}<Pagination total={favorites.length} page={currentPage} size={6} onChange={setPage} /><div className="account-products">{favorites.slice((currentPage - 1) * 6, currentPage * 6).map(p => <article className="account-product" key={p.id}><a href={productUrl(p)}><Photo product={p} /></a><div><a href={productUrl(p)}><h3>{p.name}</h3></a><p className="muted">{p.category}</p><strong>{money(p.price)}</strong></div><button onClick={() => toggleFavorite(p)} aria-label={'Убрать ' + p.name + ' из избранного'}>Убрать</button></article>)}</div>{!favorites.length && <p className="muted">Нажмите сердечко на карточке устройства в каталоге.</p>}</section>}
    {tab === 'reviews' && <section className="surface section-panel"><h2>Мои отзывы</h2><Pagination total={reviews.length} page={currentPage} size={6} onChange={setPage} /><div className="review-feed">{reviews.slice((currentPage - 1) * 6, currentPage * 6).map(review => <ReviewCard key={review.id} review={review} site={site}><div className="moderation-actions"><button onClick={() => {
                  setReviewEdit({
                    ...review
                  });
                  setError('');
                }}>Редактировать отзыв</button><button className="danger" onClick={() => {
                  setReviewDelete(review);
                  setError('');
                }}>Удалить отзыв</button></div></ReviewCard>)}</div>{!reviews.length && <p className="muted">Здесь появятся отзывы, опубликованные после входа.</p>}</section>}
   </div>
   {editingName && <Dialog title="Изменить имя" busy={busy} onClose={() => setEditingName(false)}><form className="dialog-form" onSubmit={saveName}><label>Имя<input autoFocus required maxLength={40} value={name} onChange={e => setName(e.target.value)} /></label>{error && <p className="form-error" role="alert">{error}</p>}<div className="dialog-actions"><button type="button" disabled={busy} onClick={() => setEditingName(false)}>Отмена</button><button className="primary" disabled={busy}>Сохранить имя</button></div></form></Dialog>}
   {logoutOpen && <Dialog title="Выйти из аккаунта?" busy={busy} onClose={() => setLogoutOpen(false)}><p>Избранное и отзывы останутся в вашем аккаунте.</p>{error && <p className="form-error" role="alert">{error}</p>}<div className="dialog-actions"><button disabled={busy} onClick={() => setLogoutOpen(false)}>Отмена</button><button className="primary" disabled={busy} onClick={logout}>Выйти</button></div></Dialog>}
   {reviewEdit && <Dialog title="Редактировать отзыв" busy={busy} onClose={() => setReviewEdit(null)}><form className="dialog-form" onSubmit={updateReview}><label>Оценка<select value={reviewEdit.rating} onChange={e => setReviewEdit({
              ...reviewEdit,
              rating: Number(e.target.value)
            })}>{[5, 4, 3, 2, 1].map(value => <option key={value} value={value}>{value} из 5</option>)}</select></label><label>Текст отзыва<textarea autoFocus required rows={5} maxLength={1000} value={reviewEdit.message} onChange={e => setReviewEdit({
              ...reviewEdit,
              message: e.target.value
            })} /></label>{error && <p className="form-error" role="alert">{error}</p>}<div className="dialog-actions"><button type="button" disabled={busy} onClick={() => setReviewEdit(null)}>Отмена</button><button className="primary" disabled={busy}>Сохранить отзыв</button></div></form></Dialog>}
   {reviewDelete && <Dialog title="Удалить свой отзыв?" busy={busy} onClose={() => setReviewDelete(null)}><p>Отзыв перестанет отображаться на сайте.</p>{error && <p className="form-error" role="alert">{error}</p>}<form onSubmit={e => updateReview(e, true)}><div className="dialog-actions"><button type="button" disabled={busy} onClick={() => setReviewDelete(null)}>Отмена</button><button disabled={busy} className="danger-button">Удалить отзыв</button></div></form></Dialog>}
  </>}
 </PageFrame>;
}

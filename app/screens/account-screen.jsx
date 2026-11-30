'use client';
import { useEffect, useState } from 'react';
import { useSite } from '../components/use-site';
import { PageFrame, Photo, ReviewCard } from '../components/site-ui';
import { changeAccount, keys, read, money, productUrl } from '../components/site-utils.mjs';

export default function AccountScreen() {
  const site = useSite();
  const { data, setData, account, setAccount, setNotice, toggleFavorite } = site;
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [guestFavorites, setGuestFavorites] = useState([]);
  useEffect(() => {
    setName(account.user?.name || '');
    try { setGuestFavorites(read(keys.favorites, [])); } catch {}
  }, [account.user?.id, account.user?.name]);

  async function logout() {
    setBusy(true);
    try { await changeAccount({ action: 'logout' }); window.location.assign('/login'); }
    catch (error) { setNotice(error.message); setBusy(false); }
  }
  async function saveName(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await changeAccount({ action: 'profile', name });
      setAccount(result); setNotice('Имя сохранено.');
    } catch (error) { setNotice(error.message); }
    finally { setBusy(false); }
  }
  async function importFavorites() {
    setBusy(true);
    try {
      const productIds = data.products.filter((p) => guestFavorites.includes(p.name)).map((p) => p.id);
      const result = await changeAccount({ action: 'import-favorites', productIds });
      setAccount(result);
      setData((current) => ({ ...current, favorites: current.products.filter((p) => result.favoriteIds.includes(p.id)).map((p) => p.name) }));
      setNotice('Избранное из браузера добавлено в аккаунт.');
    } catch (error) { setNotice(error.message); }
    finally { setBusy(false); }
  }
  const favorites = data?.products.filter((p) => account.favoriteIds.includes(p.id)) || [];
  const reviews = data?.reviews.filter((r) => r.userId === account.user?.id && r.userId) || [];
  const guestCount = data?.products.filter((p) => guestFavorites.includes(p.name) && !account.favoriteIds.includes(p.id)).length || 0;
  return <PageFrame site={site} view="account" title="Личный кабинет" subtitle={account.user ? 'Здравствуйте, ' + account.user.name + '.' : 'Войдите, чтобы открыть свой профиль.'}>
    {!account.user ? <section className="surface account-guest"><h2>Ваш аккаунт GadgetCompare</h2><p className="muted">Сохраняйте избранное и находите свои опубликованные отзывы.</p><div className="button-row"><a className="button-link primary-link" href="/login">Войти</a><a className="button-link" href="/register">Создать аккаунт</a></div></section> :
      <>
        <div className="account-layout">
          <section className="surface profile-card"><div className="profile-avatar" aria-hidden="true">{account.user.name.slice(0,1).toUpperCase()}</div><h2>{account.user.name}</h2><p className="muted profile-email">{account.user.email}</p><p className="muted">На сайте с {new Date(account.user.created_at).toLocaleDateString('ru-RU')}</p><button disabled={busy} onClick={logout}>Выйти из аккаунта</button></section>
          <section className="surface profile-settings"><h2>Данные профиля</h2><form onSubmit={saveName}><label>Имя<input value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} autoComplete="nickname" /></label><button disabled={busy} className="primary">Сохранить имя</button></form><div className="account-stat-links"><a href="#my-favorites"><strong>{favorites.length}</strong>В избранном</a><a href="#my-reviews"><strong>{reviews.length}</strong>Мои отзывы</a></div></section>
        </div>
        <section id="my-favorites" className="surface section-panel"><div className="section-heading"><h2>Мои устройства</h2><a href="/">Добавить из каталога →</a></div>
          {guestCount > 0 && <div className="guest-favorites-note"><p>В этом браузере есть ещё сохранённые устройства: {guestCount}.</p><button disabled={busy} onClick={importFavorites}>Добавить их в аккаунт</button></div>}
          <div className="account-products">{favorites.map((p) => <article key={p.id} className="account-product"><a href={productUrl(p)}><Photo product={p} /></a><div><a href={productUrl(p)}><h3>{p.name}</h3></a><p className="muted">{p.category}</p><strong>{money(p.price)}</strong></div><button onClick={() => toggleFavorite(p)} aria-label={'Убрать ' + p.name + ' из избранного'}>Убрать</button></article>)}</div>
          {!favorites.length && <p className="muted">Нажмите сердечко на карточке устройства, чтобы сохранить его здесь.</p>}
        </section>
        <section id="my-reviews" className="surface section-panel"><h2>Мои отзывы</h2><div className="review-feed">{reviews.slice().reverse().map((review) => <ReviewCard key={review.id} review={review} site={site} />)}</div>{!reviews.length && <p className="muted">Отзывы, опубликованные после входа в аккаунт, появятся здесь.</p>}</section>
      </>}
  </PageFrame>;
}

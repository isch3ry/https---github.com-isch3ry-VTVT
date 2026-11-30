'use client';
import { useState } from 'react';
import { useSite } from '../components/use-site';
import { PageFrame } from '../components/site-ui';
import { changeAccount } from '../components/site-utils.mjs';

export default function AuthScreen({ register = false }) {
  const site = useSite();
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    if (register && fields.get('password') !== fields.get('confirmation')) {
      setFormError('Пароли не совпадают.');
      return;
    }
    setBusy(true); setFormError('');
    try {
      await changeAccount({
        action: register ? 'register' : 'login',
        email: fields.get('email'), password: fields.get('password'),
        ...(register ? { name: fields.get('name') } : {}),
      });
      window.location.assign('/account');
    } catch (error) { setFormError(error.message); }
    finally { setBusy(false); }
  }
  const title = register ? 'Создать аккаунт' : 'Вход в аккаунт';
  return <PageFrame site={site} view="account" title={title} subtitle="Ваши устройства и отзывы в личном кабинете.">
    {site.account.user ? <section className="surface auth-card"><h2>Вы уже вошли</h2><p>{site.account.user.name}, ваш личный кабинет готов к работе.</p><a className="button-link primary-link" href="/account">Открыть личный кабинет</a></section> :
      <section className="auth-layout">
        <div className="auth-intro"><h2>Всё о вашей технике в одном месте</h2><p>Сохраняйте интересные устройства и делитесь опытом использования от своего имени.</p><a href="/">Посмотреть устройства →</a></div>
        <form className="surface auth-card" onSubmit={submit}>
          <h2>{title}</h2>
          {register && <label>Имя<input name="name" autoComplete="nickname" required maxLength={40} /></label>}
          <label>Электронная почта<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
          <label>Пароль<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} required minLength={register ? 12 : 1} maxLength={128} /></label>
          {register && <><p className="field-help">От 12 до 128 символов.</p><label>Повторите пароль<input name="confirmation" type="password" autoComplete="new-password" required minLength={12} maxLength={128} /></label></>}
          {formError && <p className="form-error" role="alert">{formError}</p>}
          <button className="primary" disabled={busy}>{busy ? 'Подождите…' : register ? 'Зарегистрироваться' : 'Войти'}</button>
          <p className="auth-switch">{register ? 'Уже есть аккаунт?' : 'Первый раз на сайте?'} <a href={register ? '/login' : '/register'}>{register ? 'Войти' : 'Зарегистрироваться'}</a></p>
        </form>
      </section>}
  </PageFrame>;
}

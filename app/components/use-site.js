'use client';
import { useEffect, useRef, useState } from 'react';
import { keys, identity, read, initialProducts, fetchReviews, publishReviews, fetchAccount, changeAccount } from './site-utils.mjs';
export function useSite() {
  const [data, setData] = useState(null);
  const [account, setAccount] = useState({ user: null, favoriteIds: [] });
  const favoriteRequests = useRef(new Set());
  const [categories, setCategories] = useState([]);
  const [categoryProfiles, setCategoryProfiles] = useState({});
  const [auth, setAuth] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [theme, setTheme] = useState('light');
  async function requestAdmin(payload) {
    const response = await fetch('/api/admin', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) {
      if (response.status === 401) setAuth((current) => ({ ...current, authenticated: false }));
      throw new Error(result.error || 'Не удалось выполнить действие.');
    }
    return result;
  }
  async function refreshAdmin() {
    const response = await fetch('/api/admin', { cache: 'no-store' });
    if (!response.ok) throw new Error('Не удалось загрузить категории.');
    const state = await response.json();
    setCategories(state.categories);
    setCategoryProfiles(state.categoryProfiles || {});
    setAuth(state);
    return state;
  }
  useEffect(() => {
    let active = true;
    let generation = 0;
    async function load() {
      const current = ++generation;
      try {
        const [products, accountState] = await Promise.all([initialProducts(), fetchAccount()]);
        if (!active || current !== generation) return;
        setAccount(accountState);
        await refreshAdmin();
        if (!active || current !== generation) return;
        let reviews = await fetchReviews();
        try {
          const legacy = read(keys.reviews, []);
          if (legacy.length) reviews = await publishReviews(legacy);
        } catch {
          if (active) setNotice('Не удалось перенести старые отзывы. Их копия сохранена в браузере.');
        }
        if (!active || current !== generation) return;
        let favorites = [];
        if (accountState.user) favorites = products.filter((p) => accountState.favoriteIds.includes(p.id)).map((p) => p.name);
        else try { favorites = read(keys.favorites, []); } catch {}
        let storedComparison = [];
        try { storedComparison = read(keys.comparison, []); } catch {}
        const comparison = storedComparison.map((p) => {
          const match = products.find((item) => item.id === p.id || item.legacyIds?.includes(p.id) || identity(item) === identity(p));
          return match?.id;
        }).filter(Boolean);
        setData({ products, reviews, favorites, comparison: [...new Set(comparison)] });
        setError('');
      } catch {
        if (active && current === generation) setError('Не удалось загрузить каталог. Проверьте запуск Next.js и сообщения в терминале. Данные браузера сохранены.');
      }
    }
    let savedTheme = 'light';
    try { savedTheme = localStorage.getItem('gadgetcompare-theme') === 'dark' ? 'dark' : 'light'; } catch {}
    setTheme(savedTheme);
    document.documentElement.dataset.theme = savedTheme;
    load();
    const onStorage = () => load();
    window.addEventListener('storage', onStorage);
    const onPageShow = (event) => {
      if (event.persisted) {
        setData(null);
        setAccount({ user: null, favoriteIds: [] });
        load();
      }
    };
    window.addEventListener('pageshow', onPageShow);
    return () => {
      active = false;
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  function commit(next, changedKeys) {
    // Если одна из записей не удалась, восстанавливаем предыдущие значения.
    const previous = [];
    try {
      for (const key of changedKeys.filter((key) => key !== 'products' && key !== 'reviews' && !(key === 'favorites' && account.user))) {
        previous.push([keys[key], localStorage.getItem(keys[key])]);
        const value = key === 'comparison'
          ? next.products.filter((p) => next.comparison.includes(p.id))
          : next[key];
        localStorage.setItem(keys[key], JSON.stringify(value));
      }
      setData(next);
      setNotice('');
      return true;
    } catch {
      for (const [key, value] of previous) {
        try {
          if (value === null) localStorage.removeItem(key);
          else localStorage.setItem(key, value);
        } catch {}
      }
      setData(next);
      setNotice('Основное действие выполнено. Не удалось сохранить часть локальных данных браузера.');
      return false;
    }
  }
  function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    try {
      localStorage.setItem('gadgetcompare-theme', next);
      document.documentElement.dataset.theme = next;
      setTheme(next);
    } catch { setNotice('Не удалось сохранить тему.'); }
  }
  function isFavorite(product) {
    return account.user ? account.favoriteIds.includes(product.id) : Boolean(data?.favorites.includes(product.name));
  }
  async function toggleFavorite(product) {
    if (account.user) {
      if (favoriteRequests.current.has(product.id)) return;
      favoriteRequests.current.add(product.id);
      try {
        const result = await changeAccount({ action: 'favorite', productId: product.id, favorite: !isFavorite(product) });
        setAccount(result);
        setData((current) => ({ ...current, favorites: current.products.filter((p) => result.favoriteIds.includes(p.id)).map((p) => p.name) }));
      } catch (error) { setNotice(error.message); }
      finally { favoriteRequests.current.delete(product.id); }
      return;
    }
    const favorites = data.favorites.includes(product.name)
      ? data.favorites.filter((name) => name !== product.name)
      : [...data.favorites, product.name];
    commit({ ...data, favorites }, ['favorites']);
  }
  function toggleCompare(product) {
    const selected = data.products.filter((p) => data.comparison.includes(p.id));
    const exists = data.comparison.includes(product.id);
    if (!exists && selected.length && selected[0].category !== product.category) {
      setNotice('Для сравнения выберите устройства одной категории.');
      return;
    }
    if (!exists && selected.length >= 3) {
      setNotice('В сравнении уже три устройства. Уберите одно на странице сравнения.');
      return;
    }
    const comparison = exists
      ? data.comparison.filter((id) => id !== product.id)
      : [...data.comparison, product.id];
    commit({ ...data, comparison }, ['comparison']);
  }
  function reviewsFor(product) {
    return data.reviews.filter((r) => r.device === product.id || r.device === identity(product));
  }
  function rating(product) {
    const reviews = reviewsFor(product);
    return reviews.length
      ? (reviews.reduce((sum, r) => sum + Number(r.rating), 0) / reviews.length).toFixed(1)
      : null;
  }
  return { account, setAccount, isFavorite, data, setData, categories, setCategories, categoryProfiles, auth, setAuth, notice, setNotice, error, theme, requestAdmin, refreshAdmin, commit, toggleTheme, toggleFavorite, toggleCompare, reviewsFor, rating };
}


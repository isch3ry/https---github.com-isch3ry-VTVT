import { productPath } from '../../lib/product-paths.mjs';
import { isCatalogImagePath } from '../../lib/product-media.mjs';
export const keys = {
  products: 'gadgetcompare.catalog.v2',
  reviews: 'gadgetcompare.reviews',
  favorites: 'gadgetcompare-favorites',
  comparison: 'gadgetcompare.comparison',
};

export const identity = (p) => JSON.stringify([p.category, p.brand, p.name]);
export const money = (value) => value == null ? 'Цена не указана' : value.toLocaleString('ru-RU') + ' ₸';
export const productUrl = productPath;
export const emptyProduct = {
  name: '', brand: '', category: 'Смартфон', price: '', screen: '', storage: '',
  ram: '', processor: '', battery: '', details: '', image: '', os: '', refreshRate: '',
};
export function read(key, fallback) {
  const saved = localStorage.getItem(key);
  if (saved === null) return fallback;
  const value = JSON.parse(saved);
  if (!Array.isArray(value)) throw new Error('Неверный формат сохранённых данных');
  return value;
}
export async function initialProducts() {
  const response = await fetch('/api/gadgets', { cache: 'no-store' });
  if (!response.ok) throw new Error('Не удалось загрузить каталог с сервера.');
  const serverProducts = await response.json();
  if (!Array.isArray(serverProducts)) throw new Error('Сервер вернул неверный каталог.');

  return serverProducts;
}

export function safeImage(value) {
  return isCatalogImagePath(value) || (typeof value === 'string' &&
    /^(https?:\/\/|data:image\/(png|jpeg|webp|gif);base64,)/i.test(value));
}
export function decodeId(value) {
  if (!value?.startsWith('%')) return value;
  try { return decodeURIComponent(value); } catch { return value; }
}

export async function fetchReviews() {
  const response = await fetch('/api/reviews', { cache: 'no-store' });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Не удалось загрузить отзывы.');
  return result;
}
export async function publishReviews(reviews, accountReview = false) {
  const response = await fetch('/api/reviews', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reviews, accountReview }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Не удалось сохранить отзывы.');
  return result;
}

export async function fetchAccount() {
  const response = await fetch('/api/account', { cache: 'no-store' });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Не удалось загрузить аккаунт.');
  return result;
}
export async function changeAccount(payload) {
  const response = await fetch('/api/account', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Не удалось выполнить действие.');
  return result;
}

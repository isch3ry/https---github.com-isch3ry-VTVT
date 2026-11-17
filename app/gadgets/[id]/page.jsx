'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import baseGadgets from '../../../gadgets.json';

const productsKey = 'gadgetcompare.products';
const reviewsKey = 'gadgetcompare.reviews';

function deviceKey(gadget) {
  return JSON.stringify([gadget.category, gadget.brand, gadget.name]);
}

function readList(key) {
  const items = JSON.parse(localStorage.getItem(key) ?? '[]');
  if (!Array.isArray(items)) throw new Error('Некорректный формат данных');
  return items;
}

function findProduct(id, localProducts) {
  const products = [...baseGadgets, ...localProducts];
  return products.find((product) => deviceKey(product) === id);
}

function findReviews(id) {
  return readList(reviewsKey).filter((review) => review.device === id);
}

export default function GadgetPage() {
  const { id: routeId } = useParams();
let id = routeId;

if (typeof routeId === 'string' && routeId.startsWith('%')) {
  try {
    id = decodeURIComponent(routeId);
  } catch {
    // Некорректный адрес обработает сообщение «Товар не найден».
  }
}
  const [page, setPage] = useState(null);
  const [status, setStatus] = useState('');

  useEffect(() => {
    function loadPage() {
      try {
        setPage({
          id,
          product: findProduct(id, readList(productsKey)),
          reviews: findReviews(id),
        });
      } catch {
        setPage({ id, error: 'Не удалось прочитать данные из браузера.' });
      }
    }

    setStatus('');
    loadPage();

    function syncPage(event) {
      if (event.key === productsKey || event.key === reviewsKey || event.key === null) {
        loadPage();
      }
    }

    window.addEventListener('storage', syncPage);
    return () => window.removeEventListener('storage', syncPage);
  }, [id]);

  if (page?.id !== id) return <main className="wrap">Загрузка товара…</main>;

  if (!page.product) {
    return (
      <main className="wrap">
        <Link href="/">← В каталог</Link>
        <p>{page.error ?? 'Товар не найден. Возможно, он добавлен в другом браузере.'}</p>
      </main>
    );
  }

  const { product, reviews } = page;

  const specs = [
    ['Категория', product.category],
    ['Бренд', product.brand],
    ['Экран', `${product.screen.toLocaleString('ru-RU')}″`],
    ['Процессор', product.processor ?? 'Нет данных'],
    ['Оперативная память', product.ram == null ? 'Нет данных' : `${product.ram} ГБ`],
    ['Встроенная память', `${product.storage} ГБ`],
    ['Аккумулятор', product.battery ?? 'Нет данных'],
    ['Цена', product.price == null ? 'Нет данных' : `${product.price.toLocaleString('ru-RU')} ₸`],
  ];

  if (product.details) specs.push(['Дополнительно', product.details]);

  function submitReview(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);

    const author = fields.get('author').trim();
    const message = fields.get('message').trim();
    const rating = Number(fields.get('rating'));

    if (!author || !message || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      setStatus('Укажите имя и оценку, затем напишите отзыв.');
      return;
    }

    try {
      const nextReviews = [
        ...readList(reviewsKey),
        { device: id, author, message, rating },
      ];

      localStorage.setItem(reviewsKey, JSON.stringify(nextReviews));
      setPage({
        ...page,
        reviews: nextReviews.filter((review) => review.device === id),
      });
      form.reset();
      setStatus('Отзыв сохранён.');
    } catch {
      setStatus('Не удалось сохранить отзыв в браузере.');
    }
  }

  const average = reviews.length
    ? (reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length)
        .toLocaleString('ru-RU', { maximumFractionDigits: 1 })
    : null;

  return (
    <main className="wrap product-page">
      <Link href="/">← В каталог</Link>
      <h1>{product.name}</h1>

      <section className="panel" aria-labelledby="specs-title">
        <h2 id="specs-title">Характеристики</h2>
        <dl className="product-specs">
          {specs.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="panel" aria-labelledby="reviews-title">
        <h2 id="reviews-title">Отзывы владельцев</h2>
        <p>
          {average === null
            ? 'У этой модели пока нет отзывов.'
            : `Средняя оценка ${average} из 5 · Отзывов ${reviews.length}`}
        </p>

        <div id="review-list">
          {reviews.map((review, index) => (
            <article key={index}>
              <h3>{review.author} · {review.rating} из 5</h3>
              <p>{review.message}</p>
            </article>
          )).reverse()}
        </div>

        <h3>Оставить отзыв</h3>
        <form id="review-form" onSubmit={submitReview}>
          <div className="form-fields">
            <label>
              Имя
              <input name="author" maxLength={40} required />
            </label>
            <label>
              Оценка
              <select name="rating" defaultValue="" required>
                <option value="">Выберите оценку</option>
                {[5, 4, 3, 2, 1].map((rating) => (
                  <option key={rating} value={rating}>{rating}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Ваш опыт использования
            <textarea name="message" rows={4} maxLength={1000} required />
          </label>
          <button type="submit">Сохранить отзыв</button>
          <p role="status">{status}</p>
        </form>
      </section>
    </main>
  );
}
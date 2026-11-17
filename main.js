import baseGadgets from './gadgets.json';

const productsKey = 'gadgetcompare.products';
const productForm = document.querySelector('#product-form');
const productStatus = document.querySelector('#product-status');

function readList(key) {
  const items = JSON.parse(localStorage.getItem(key) ?? '[]');
  if (!Array.isArray(items)) throw new Error('Некорректный формат списка');
  return items;
}

const gadgets = [...baseGadgets];

try {
  for (const product of readList(productsKey)) {
    gadgets.push({ price: 0, processor: 'Нет данных', ...product });
  }
} catch {
  productStatus.textContent = 'Не удалось загрузить сохранённые товары.';
}

const catalog = document.querySelector('#catalog');
const search = document.querySelector('#search');
const category = document.querySelector('#category');
const brand = document.querySelector('#brand');
const maxPrice = document.querySelector('#max-price');
const sortPrice = document.querySelector('#sort-price');

const brands = [...new Set(gadgets.map((gadget) => gadget.brand))];
brands.sort((first, second) => first.localeCompare(second, 'ru'));

for (const name of brands) {
  brand.add(new Option(name, name));
}
const resultCount = document.querySelector('#result-count');
const comparisonStatus = document.querySelector('#comparison-status');
const compareLink = document.querySelector('#compare-link');
const comparisonKey = 'gadgetcompare.comparison';
const maxDevices = 3;
let selected = [];

function syncComparison() {
  try {
    selected = readList(comparisonKey);
  } catch {
    selected = [];
    comparisonStatus.textContent = 'Не удалось загрузить список сравнения.';
  }

  compareLink.textContent = `Сравнение (${selected.length})`;
}

syncComparison();

window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    syncComparison();
    renderCatalog();
  }
});

window.addEventListener('storage', (event) => {
  if (event.key === comparisonKey || event.key === null) {
    syncComparison();
    renderCatalog();
  }
});
const favoritesOnly = document.querySelector('#favorites-only');
const favoritesKey = 'gadgetcompare-favorites';
const favorites = new Set(loadFavorites());

function loadFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(favoritesKey) ?? '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function toggleFavorite(gadget) {
  if (favorites.has(gadget.name)) {
    favorites.delete(gadget.name);
  } else {
    favorites.add(gadget.name);
  }

  localStorage.setItem(favoritesKey, JSON.stringify([...favorites]));
  renderCatalog();

  const favoriteButton = catalog.querySelector(
    `[data-favorite="${gadgets.indexOf(gadget)}"]`
  );
  (favoriteButton ?? favoritesOnly).focus();
}

function formatScreen(gadget) {
  return `${gadget.screen.toLocaleString('ru-RU')}″`;
}

function formatStorage(gadget) {
  return `${gadget.storage} ГБ`;
}
function formatPrice(gadget) {
  return `${gadget.price.toLocaleString('ru-RU')} ₸`;
}

function toggleComparison(gadget) {
  const key = reviewDeviceKey(gadget);
  const isSelected = selected.some((device) => reviewDeviceKey(device) === key);

  if (!isSelected && selected.length > 0 && selected[0].category !== gadget.category) {
    comparisonStatus.textContent = 'Выберите устройства одной категории.';
    return;
  }

  if (!isSelected && selected.length >= maxDevices) {
    comparisonStatus.textContent = 'Можно сравнить до трёх устройств. Сначала уберите одно.';
    return;
  }

  const nextSelected = isSelected
    ? selected.filter((device) => reviewDeviceKey(device) !== key)
    : [...selected, gadget];

  try {
    localStorage.setItem(comparisonKey, JSON.stringify(nextSelected));
  } catch {
    comparisonStatus.textContent = 'Не удалось сохранить список сравнения.';
    return;
  }

  syncComparison();
  comparisonStatus.textContent = `Выбрано устройств: ${selected.length} из ${maxDevices}.`;
  renderCatalog();

  const cardButton = catalog.querySelector(`[data-device="${gadgets.indexOf(gadget)}"]`);
  (cardButton ?? search).focus();
}

function createCard(gadget) {
  const card = document.createElement('article');
  const type = document.createElement('p');
  const title = document.createElement('h2');
  const specs = document.createElement('p');
  const button = document.createElement('button');

  type.className = 'device-type';
  type.textContent = `${gadget.category} · ${gadget.brand}`;
  title.textContent = gadget.name;
  specs.textContent = `Экран ${formatScreen(gadget)} · Память ${formatStorage(gadget)}`;

  button.type = 'button';
  button.dataset.device = gadgets.indexOf(gadget);
  const isCompared = selected.some((device) =>
  reviewDeviceKey(device) === reviewDeviceKey(gadget)
);
button.textContent = isCompared ? 'Убрать из сравнения' : 'К сравнению';
  button.setAttribute('aria-label', `${button.textContent}: ${gadget.name}`);
  button.addEventListener('click', () => toggleComparison(gadget));

      const isFavorite = favorites.has(gadget.name);
  const favoriteButton = document.createElement('button');
  const favoriteIcon = document.createElement('span');

  favoriteButton.type = 'button';
  favoriteButton.className = 'favorite-button';
  favoriteButton.dataset.favorite = gadgets.indexOf(gadget);
  favoriteButton.setAttribute('aria-label', `Избранное — ${gadget.name}`);
  favoriteButton.setAttribute('aria-pressed', String(isFavorite));
  favoriteButton.title = isFavorite ? 'Убрать из избранного' : 'В избранное';

  favoriteIcon.setAttribute('aria-hidden', 'true');
  favoriteIcon.textContent = isFavorite ? '♥' : '♡';
  favoriteButton.append(favoriteIcon);
  favoriteButton.addEventListener('click', () => toggleFavorite(gadget));

    const price = document.createElement('p');
  price.textContent = `Учебная цена: ${formatPrice(gadget)}`;

  card.append(type, title, specs, price);

if (gadget.details) {
  const details = document.createElement('p');
  details.textContent = gadget.details;
  card.append(details);
}

card.append(button, favoriteButton);
const detailsLink = document.createElement('a');
detailsLink.className = 'product-details-link';
detailsLink.href = `/gadgets/${encodeURIComponent(reviewDeviceKey(gadget))}`;
detailsLink.textContent = 'Подробнее';
detailsLink.setAttribute('aria-label', `Подробнее о ${gadget.name}`);
card.append(detailsLink);
  return card;
}

function renderCatalog() {
  const query = search.value.trim().toLowerCase();
  const priceLimit = maxPrice.valueAsNumber;

  const visibleGadgets = gadgets.filter((gadget) => {
    const matchesSearch = gadget.name.toLowerCase().includes(query);
    const matchesCategory = !category.value || gadget.category === category.value;
    const matchesBrand = !brand.value || gadget.brand === brand.value;
    const matchesPrice = Number.isNaN(priceLimit) || gadget.price <= priceLimit;
    const matchesFavorites = !favoritesOnly.checked || favorites.has(gadget.name);

    return matchesSearch && matchesCategory && matchesBrand
      && matchesPrice && matchesFavorites;
  });

  if (sortPrice.value === 'asc') {
    visibleGadgets.sort((first, second) => first.price - second.price);
  } else if (sortPrice.value === 'desc') {
    visibleGadgets.sort((first, second) => second.price - first.price);
  }

  catalog.replaceChildren(...visibleGadgets.map(createCard));
  resultCount.textContent = visibleGadgets.length
    ? `Найдено устройств: ${visibleGadgets.length}`
    : 'Устройства не найдены. Попробуйте изменить поиск или фильтры.';
}

const themeToggle = document.querySelector('#theme-toggle');
const themeKey = 'gadgetcompare-theme';

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeToggle.textContent = theme === 'dark' ? 'Светлая тема' : 'Тёмная тема';
}

const savedTheme = localStorage.getItem(themeKey);
applyTheme(savedTheme === 'dark' ? 'dark' : 'light');

themeToggle.addEventListener('click', () => {
  const nextTheme = document.documentElement.dataset.theme === 'dark'
    ? 'light'
    : 'dark';

  applyTheme(nextTheme);
  localStorage.setItem(themeKey, nextTheme);
});
search.addEventListener('input', renderCatalog);
category.addEventListener('change', renderCatalog);
favoritesOnly.addEventListener('change', renderCatalog);
brand.addEventListener('change', renderCatalog);
maxPrice.addEventListener('input', renderCatalog);
sortPrice.addEventListener('change', renderCatalog);
renderCatalog();

const reviewKey = 'gadgetcompare.reviews';
const reviewDevice = document.querySelector('#review-device');
const reviewForm = document.querySelector('#review-form');
const reviewSummary = document.querySelector('#review-summary');
const reviewList = document.querySelector('#review-list');
const reviewStatus = document.querySelector('#review-status');

function reviewDeviceKey(gadget) {
  return JSON.stringify([gadget.category, gadget.brand, gadget.name]);
}

function refreshReviewDevices() {
  const current = reviewDevice.value;
  const options = new Map();

  for (const gadget of gadgets) {
    const key = reviewDeviceKey(gadget);
    options.set(key, new Option(`${gadget.brand} · ${gadget.name}`, key));
  }

  reviewDevice.replaceChildren(...options.values());

  if (options.has(current)) {
    reviewDevice.value = current;
  }

  renderReviews();
}

function renderReviews() {
  reviewList.replaceChildren();

  try {
    const reviews = readList(reviewKey)
      .filter((review) => review.device === reviewDevice.value)
      .reverse();

    if (reviews.length === 0) {
      reviewSummary.textContent = 'У этой модели пока нет отзывов.';
      return;
    }

    const total = reviews.reduce((sum, review) => sum + review.rating, 0);
    const average = (total / reviews.length).toLocaleString('ru-RU', {
      maximumFractionDigits: 1,
    });
    reviewSummary.textContent = `Средняя оценка ${average} из 5 · Отзывов: ${reviews.length}`;

    for (const review of reviews) {
      const card = document.createElement('article');
      const title = document.createElement('h3');
      const message = document.createElement('p');

      title.textContent = `${review.author} · ${review.rating} из 5`;
      message.textContent = review.message;
      card.append(title, message);
      reviewList.append(card);
    }
  } catch {
    reviewSummary.textContent = 'Не удалось загрузить отзывы из браузера.';
  }
}

reviewDevice.addEventListener('change', () => {
  reviewStatus.textContent = '';
  renderReviews();
});

reviewForm.addEventListener('submit', (event) => {
  event.preventDefault();

  const fields = new FormData(reviewForm);
  const review = {
    device: reviewDevice.value,
    author: fields.get('author').trim(),
    rating: Number(fields.get('rating')),
    message: fields.get('message').trim(),
  };

  if (!review.device || !review.author || !review.message
      || !Number.isInteger(review.rating) || review.rating < 1 || review.rating > 5) {
    reviewStatus.textContent = 'Выберите модель, укажите имя и оценку, затем напишите отзыв.';
    return;
  }

  try {
    const reviews = readList(reviewKey);
    localStorage.setItem(reviewKey, JSON.stringify([...reviews, review]));
  } catch {
    reviewStatus.textContent = 'Не удалось сохранить отзыв в браузере.';
    return;
  }

  reviewForm.reset();
  renderReviews();
  reviewStatus.textContent = 'Отзыв сохранён.';
});

window.addEventListener('storage', (event) => {
  if (event.key === reviewKey || event.key === null) renderReviews();
});
refreshReviewDevices();
productForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const fields = new FormData(productForm);

  const product = {
    name: fields.get('name').trim(),
    brand: fields.get('brand').trim(),
    category: fields.get('category'),
    screen: Number(fields.get('screen')),
    storage: Number(fields.get('storage')),
    price: Number(fields.get('price')),
    processor: fields.get('processor').trim() || 'Нет данных',
    ram: fields.get('ram') ? Number(fields.get('ram')) : null,
    battery: fields.get('battery').trim() || null,
    details: fields.get('details').trim(),
  };

  if (!product.name || !product.brand) {
    productStatus.textContent = 'Укажите название и бренд.';
    return;
  }

    const submitButton = productForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  productStatus.textContent = 'Сохраняем товар…';

  try {
    const response = await fetch('/api/gadgets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(product),
    });

    if (!response.headers.get('content-type')?.includes('application/json')) {
      throw new Error('Запустите сайт командой npm run dev:next.');
    }

    const result = await response.json();
    if (!response.ok) throw new Error(result.error);

    gadgets.push(result);
  } catch (error) {
    productStatus.textContent = error.message || 'Не удалось сохранить товар.';
    return;
  } finally {
    submitButton.disabled = false;
  }

  productForm.reset();
  search.value = product.name;
  category.value = '';
  brand.value = '';
  maxPrice.value = '';
  favoritesOnly.checked = false;
  renderCatalog();
  refreshReviewDevices();

  productStatus.textContent = 'Товар добавлен. Его карточка показана в каталоге.';
});

async function loadServerCatalog() {
  try {
    const response = await fetch('/api/gadgets', { cache: 'no-store' });

    if (!response.ok) throw new Error('Каталог недоступен');

    const products = await response.json();
    if (!Array.isArray(products)) throw new Error('Некорректный ответ каталога');

    for (const product of products) {
      const existing = gadgets.find((gadget) =>
        reviewDeviceKey(gadget) === reviewDeviceKey(product) &&
        gadget.screen === product.screen &&
        gadget.storage === product.storage &&
        gadget.price === product.price
      );

      if (existing) {
        Object.assign(existing, product);
      } else {
        gadgets.push(product);
      }
    }

    const currentBrand = brand.value;
    brands.splice(0, brands.length, ...new Set(gadgets.map((gadget) => gadget.brand)));
    brands.sort((first, second) => first.localeCompare(second, 'ru'));
    brand.replaceChildren(
      new Option('Все бренды', ''),
      ...brands.map((name) => new Option(name, name)),
    );
    brand.value = currentBrand;

    renderCatalog();
    refreshReviewDevices();
  } catch {
    productStatus.textContent = 'Для записи товаров в файл запустите npm run dev:next.';
  }
}

loadServerCatalog();
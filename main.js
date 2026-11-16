import baseGadgets from './gadgets.json';

const productForm = document.querySelector('#product-form');
const productStatus = document.querySelector('#product-status');
const taskForm = document.querySelector('#task-form');
const taskStatus = document.querySelector('#task-status');
const taskList = document.querySelector('#task-list');
const productsKey = 'gadgetcompare.products';
const tasksKey = 'gadgetcompare.tasks';
const defaultTasks = [
  { title: 'Проверить заряд наушников', completedOn: '' },
  { title: 'Проверить свободное место на телефоне', completedOn: '' },
];

function readList(key, fallback = []) {
  const saved = localStorage.getItem(key);
  if (saved === null) return fallback;
  const list = JSON.parse(saved);
  if (!Array.isArray(list)) throw new Error('Invalid saved list');
  return list;
}

const gadgets = [...baseGadgets];
try {
  gadgets.push(...readList(productsKey).map((product) => ({ price: 0, processor: 'Нет данных', ...product })));
} catch {
  productStatus.textContent = 'Не удалось прочитать локальные товары.';
}

const catalog = document.querySelector('#catalog');
const search = document.querySelector('#search');
const category = document.querySelector('#category');
const brand = document.querySelector('#brand');
const maxPrice = document.querySelector('#max-price');
const sortPrice = document.querySelector('#sort-price');

function refreshBrands() {
  const current = brand.value;
  const names = [...new Set(gadgets.map((gadget) => gadget.brand))];
  names.sort((first, second) => first.localeCompare(second, 'ru'));
  brand.replaceChildren(new Option('Все бренды', ''), ...names.map((name) => new Option(name, name)));
  brand.value = current;
}
refreshBrands();
const resultCount = document.querySelector('#result-count');
const comparisonStatus = document.querySelector('#comparison-status');
const selectedDevices = document.querySelector('#selected-devices');
const comparisonTable = document.querySelector('#comparison-table');

const selected = [];
const maxDevices = 3;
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
  const index = selected.indexOf(gadget);

  if (index !== -1) {
    selected.splice(index, 1);
  } else {
    if (selected.length > 0 && selected[0].category !== gadget.category) {
      comparisonStatus.textContent = 'Для сравнения выберите устройства одной категории.';
      return;
    }

    if (selected.length >= maxDevices) {
      comparisonStatus.textContent = 'Можно сравнить до трёх устройств. Уберите одно, чтобы добавить другое.';
      return;
    }

    selected.push(gadget);
  }

  comparisonStatus.textContent = `Выбрано устройств: ${selected.length} из ${maxDevices}.`;
  renderComparison();
  renderCatalog();

  // После обновления карточек возвращаем фокус на кнопку модели.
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
  button.textContent = selected.includes(gadget) ? 'Убрать из сравнения' : 'К сравнению';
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

function addHeader(row, label, scope) {
  const header = document.createElement('th');
  header.scope = scope;
  header.textContent = label;
  row.append(header);
}

function renderComparison() {
  selectedDevices.replaceChildren();
  comparisonTable.replaceChildren();

  for (const gadget of selected) {
    const item = document.createElement('li');
    const button = document.createElement('button');

    button.type = 'button';
    button.textContent = 'Убрать';
    button.setAttribute('aria-label', `Убрать из сравнения: ${gadget.name}`);
    button.addEventListener('click', () => toggleComparison(gadget));

    item.append(gadget.name, button);
    selectedDevices.append(item);
  }

  if (selected.length < 2) return;

  const table = document.createElement('table');
  const caption = table.createCaption();
  caption.textContent = 'Характеристики выбранных устройств';

  const heading = table.createTHead().insertRow();
  addHeader(heading, 'Характеристика', 'col');
  for (const gadget of selected) {
    addHeader(heading, gadget.name, 'col');
  }

  const body = table.createTBody();
    const characteristics = [
    ['Экран', formatScreen],
    ['Процессор', (gadget) => gadget.processor],
    ['Оперативная память', (gadget) =>
      gadget.ram == null ? 'Нет данных' : `${gadget.ram} ГБ`],
    ['Встроенная память', formatStorage],
    ['Аккумулятор', (gadget) => gadget.battery ?? 'Нет данных'],
    ['Учебная цена', formatPrice],
  ];

  for (const [label, getValue] of characteristics) {
    const row = body.insertRow();
    addHeader(row, label, 'row');

    for (const gadget of selected) {
      row.insertCell().textContent = getValue(gadget);
    }
  }

  comparisonTable.append(table);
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
productForm.addEventListener('submit', (event) => {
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
  try {
    localStorage.setItem(productsKey, JSON.stringify([...readList(productsKey), product]));
  } catch {
    productStatus.textContent = 'Не удалось сохранить товар в браузере.';
    return;
  }
  gadgets.push(product);
  refreshBrands();
  productForm.reset();
  brand.value = '';
  maxPrice.value = '';
  favoritesOnly.checked = false;
  search.value = '';
  category.value = '';
  renderCatalog();
  productStatus.textContent = 'Товар добавлен в каталог.';
});

function today() {
  return new Date().toDateString();
}

function renderTasks() {
  try {
    const date = today();
    const tasks = readList(tasksKey, defaultTasks);
    taskList.replaceChildren(...tasks.map((task, index) => {
      const item = document.createElement('li');
      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      const remove = document.createElement('button');
      checkbox.type = 'checkbox';
      checkbox.checked = task.completedOn === date;
      checkbox.addEventListener('change', () => {
        const completedOn = checkbox.checked ? today() : '';
        if (saveTasks(tasks.map((entry, position) => position === index
          ? { ...entry, completedOn }
          : entry))) task.completedOn = completedOn;
        else checkbox.checked = task.completedOn === today();
      });
      remove.type = 'button';
      remove.textContent = 'Удалить';
      remove.setAttribute('aria-label', 'Удалить дело «' + task.title + '»');
      remove.addEventListener('click', () => {
        if (saveTasks(tasks.filter((_, position) => position !== index))) renderTasks();
      });
      label.append(checkbox, document.createTextNode(task.title));
      item.append(label, remove);
      return item;
    }));
    renderedDate = date;
  } catch {
    taskStatus.textContent = 'Не удалось прочитать список дел.';
  }
}

function saveTasks(tasks) {
  try {
    localStorage.setItem(tasksKey, JSON.stringify(tasks));
    taskStatus.textContent = '';
    return true;
  } catch {
    taskStatus.textContent = 'Не удалось сохранить список дел.';
    return false;
  }
}

taskForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const title = new FormData(taskForm).get('task').trim();
  if (!title) {
    taskStatus.textContent = 'Введите название дела.';
    return;
  }
  try {
    if (!saveTasks([...readList(tasksKey, defaultTasks), { title, completedOn: '' }])) return;
    taskForm.reset();
    renderTasks();
    taskStatus.textContent = 'Дело добавлено.';
  } catch {
    taskStatus.textContent = 'Не удалось прочитать список дел.';
  }
});

let renderedDate;
search.addEventListener('input', renderCatalog);
category.addEventListener('change', renderCatalog);
favoritesOnly.addEventListener('change', renderCatalog);
brand.addEventListener('change', renderCatalog);
maxPrice.addEventListener('input', renderCatalog);
sortPrice.addEventListener('change', renderCatalog);
renderCatalog();
window.addEventListener('storage', (event) => {
  if (event.key === tasksKey || event.key === null) renderTasks();
});
setInterval(() => {
  if (renderedDate !== today()) renderTasks();
}, 10000);
renderTasks();

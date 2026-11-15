import gadgets from './gadgets.json';

const catalog = document.querySelector('#catalog');
const search = document.querySelector('#search');
const category = document.querySelector('#category');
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

    const favoriteButton = document.createElement('button');
  favoriteButton.type = 'button';
  favoriteButton.dataset.favorite = gadgets.indexOf(gadget);
  favoriteButton.textContent = favorites.has(gadget.name)
    ? 'Убрать из избранного'
    : 'В избранное';
  favoriteButton.setAttribute(
    'aria-label',
    `${favoriteButton.textContent}: ${gadget.name}`
  );
  favoriteButton.addEventListener('click', () => toggleFavorite(gadget));

  const actions = document.createElement('div');
  actions.className = 'card-actions';
  actions.append(button, favoriteButton);

  card.append(type, title, specs, actions);
  return card;
}

function renderCatalog() {
  const query = search.value.trim().toLowerCase();
  const visibleGadgets = gadgets.filter((gadget) => {
    const matchesCategory = !category.value || gadget.category === category.value;
        const matchesSearch = gadget.name.toLowerCase().includes(query);
    const matchesFavorites = !favoritesOnly.checked || favorites.has(gadget.name);
    return matchesCategory && matchesSearch && matchesFavorites;
  });

  catalog.replaceChildren(...visibleGadgets.map(createCard));
  resultCount.textContent = visibleGadgets.length
    ? `Найдено устройств: ${visibleGadgets.length}`
    : 'Устройства не найдены. Попробуйте изменить поиск или категорию.';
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
    ['Встроенная память', formatStorage],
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

search.addEventListener('input', renderCatalog);
category.addEventListener('change', renderCatalog);
favoritesOnly.addEventListener('change', renderCatalog);
renderCatalog();
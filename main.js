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

  card.append(type, title, specs, button);
  return card;
}

function renderCatalog() {
  const query = search.value.trim().toLowerCase();
  const visibleGadgets = gadgets.filter((gadget) => {
    const matchesCategory = !category.value || gadget.category === category.value;
    return matchesCategory && gadget.name.toLowerCase().includes(query);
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
renderCatalog();
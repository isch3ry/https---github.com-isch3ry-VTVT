import gadgets from './gadgets.json';

const catalog = document.querySelector('#catalog');
const search = document.querySelector('#search');
const category = document.querySelector('#category');
const resultCount = document.querySelector('#result-count');

function createCard(gadget) {
  const card = document.createElement('article');
  const type = document.createElement('p');
  const title = document.createElement('h2');
  const specs = document.createElement('p');

  type.className = 'device-type';
  type.textContent = gadget.category + ' · ' + gadget.brand;
  title.textContent = gadget.name;
  specs.textContent = 'Экран ' + gadget.screen.toLocaleString('ru-RU') + '″ · Память ' + gadget.storage + ' ГБ';
  card.append(type, title, specs);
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
    ? 'Найдено устройств: ' + visibleGadgets.length
    : 'Устройства не найдены. Попробуйте изменить поиск или категорию.';
}

search.addEventListener('input', renderCatalog);
category.addEventListener('change', renderCatalog);
renderCatalog();

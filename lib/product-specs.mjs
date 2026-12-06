const screen = { key: 'screen', label: 'Диагональ', unit: '″', type: 'number', min: 0.1, step: 0.1 };
const storage = { key: 'storage', label: 'Память', unit: ' ГБ', type: 'number', min: 1, step: 1 };
const ram = { key: 'ram', label: 'Оперативная память', unit: ' ГБ', type: 'number', min: 1, step: 1 };
const processor = { key: 'processor', label: 'Процессор', type: 'text' };
const os = { key: 'os', label: 'Операционная система', type: 'text' };
const battery = { key: 'battery', label: 'Аккумулятор', type: 'text' };
const refreshRate = { key: 'refreshRate', label: 'Частота экрана', unit: ' Гц', type: 'number', min: 1, step: 1 };
const camera = { key: 'camera', label: 'Основная камера', unit: ' Мп', type: 'number', min: 0.1, step: 0.1 };
const gpu = { key: 'gpu', label: 'Видеокарта', type: 'text' };
const weight = { key: 'weight', label: 'Вес', unit: ' г', type: 'number', min: 0.1, step: 0.1 };
const autonomy = { key: 'autonomy', label: 'Время работы', unit: ' ч', type: 'number', min: 0.1, step: 0.1 };
const connection = { key: 'connection', label: 'Подключение', type: 'text' };
const noiseCancellation = { key: 'noiseCancellation', label: 'Шумоподавление', type: 'text' };
const suction = { key: 'suction', label: 'Сила всасывания', unit: ' Па', type: 'number', min: 1, step: 1 };
const runtimeMinutes = { key: 'runtimeMinutes', label: 'Время работы', unit: ' мин', type: 'number', min: 1, step: 1 };
const cleaningType = { key: 'cleaningType', label: 'Тип уборки', type: 'text' };
const navigation = { key: 'navigation', label: 'Навигация', type: 'text' };
const dockType = { key: 'dockType', label: 'Станция', type: 'text' };

const profiles = {
  phone: [screen, storage, ram, processor, camera, battery, os, refreshRate],
  tablet: [screen, storage, ram, processor, battery, os, refreshRate, camera],
  laptop: [screen, storage, ram, processor, gpu, battery, os, refreshRate, weight],
  headphones: [connection, noiseCancellation, autonomy, weight],
  vacuum: [suction, runtimeMinutes, battery, cleaningType, navigation, dockType, weight],
  general: [screen, storage, ram, processor, battery, os, weight],
};

export function specificationProfile(category = '') {
  const name = category.trim().toLocaleLowerCase('ru');
  if (name.startsWith('смартфон')) return 'phone';
  if (name.startsWith('планшет')) return 'tablet';
  if (name.startsWith('ноутбук') || name === 'laptop') return 'laptop';
  if (name.startsWith('наушник')) return 'headphones';
  if (name.startsWith('робот') && name.includes('пылесос')) return 'vacuum';
  if (name === 'robot vacuum' || name === 'robot vacuums') return 'vacuum';
  return 'general';
}
export const specificationProfiles = [
  ['phone','Смартфоны'], ['tablet','Планшеты'], ['laptop','Ноутбуки'],
  ['headphones','Наушники'], ['general','Универсальные устройства'],
  ['vacuum','Роботы-пылесосы'],
];
export function getSpecifications(category = '', categoryProfiles = {}) {
  return profiles[categoryProfiles[category]] || profiles[specificationProfile(category)];
}

export const allSpecifications = [...new Map(Object.values(profiles).flat().map((field) => [field.key, field])).values()];

export function bestDirection(key) {
  return { storage:'max', ram:'max', refreshRate:'max', autonomy:'max', suction:'max', runtimeMinutes:'max', price:'min', weight:'min' }[key] || null;
}

export function formatSpecification(product, field) {
  const value = product[field.key];
  if (value == null || value === '') return 'Нет данных';
  return (typeof value === 'number' ? value.toLocaleString('ru-RU') : value) + (field.unit || '');
}

export function comparisonRows(products, categoryProfiles = {}) {
  if (!products.length) return [];
  const fields = [
    { key: 'brand', label: 'Бренд', type: 'text' },
    ...getSpecifications(products[0].category, categoryProfiles),
    { key: 'price', label: 'Цена', unit: ' ₸', type: 'number' },
  ];
  return fields.map((field) => {
    const values = products.map((product) => {
      const value = product[field.key];
      if (value == null || value === '') return null;
      if (field.type === 'number') return Number(value);
      return String(value).trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru');
    });
    const direction = bestDirection(field.key);
    const complete = values.length > 1 && values.every((value) => typeof value === 'number' && Number.isFinite(value));
    const different = new Set(values).size > 1;
    const best = direction && complete && different
      ? (direction === 'max' ? Math.max(...values) : Math.min(...values))
      : null;
    const winners = best === null ? [] : products.filter((_, index) => values[index] === best).map((product) => product.id);
    return { ...field, different, winners, advantage: direction === 'min' ? 'Меньшее значение' : 'Большее значение' };
  });
}

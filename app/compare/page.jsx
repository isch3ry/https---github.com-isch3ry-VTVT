'use client';

import { useEffect, useState } from 'react';

const comparisonKey = 'gadgetcompare.comparison';

const characteristics = [
  ['Бренд', (device) => device.brand],
  ['Экран', (device) => `${device.screen.toLocaleString('ru-RU')}″`],
  ['Процессор', (device) => device.processor ?? 'Нет данных'],
  ['Оперативная память', (device) => device.ram == null ? 'Нет данных' : `${device.ram} ГБ`],
  ['Встроенная память', (device) => `${device.storage} ГБ`],
  ['Аккумулятор', (device) => device.battery ?? 'Нет данных'],
  ['Цена', (device) => device.price == null ? 'Нет данных' : `${device.price.toLocaleString('ru-RU')} ₸`],
];

function deviceKey(device) {
  return JSON.stringify([device.category, device.brand, device.name]);
}

export default function ComparePage() {
  const [devices, setDevices] = useState(null);
  const [status, setStatus] = useState('');

  useEffect(() => {
    function loadDevices() {
      try {
        const saved = JSON.parse(localStorage.getItem(comparisonKey) ?? '[]');
        if (!Array.isArray(saved)) throw new Error('Некорректный список');
        setDevices(saved);
        setStatus('');
      } catch {
        setDevices([]);
        setStatus('Не удалось загрузить список сравнения.');
      }
    }

    function syncDevices(event) {
      if (event.key === comparisonKey || event.key === null) loadDevices();
    }

    document.documentElement.dataset.theme =
      localStorage.getItem('gadgetcompare-theme') === 'dark' ? 'dark' : 'light';

    loadDevices();
    window.addEventListener('storage', syncDevices);
    return () => window.removeEventListener('storage', syncDevices);
  }, []);

  function removeDevice(device) {
    const nextDevices = devices.filter((item) => deviceKey(item) !== deviceKey(device));

    try {
      localStorage.setItem(comparisonKey, JSON.stringify(nextDevices));
      setDevices(nextDevices);
      setStatus(`${device.name} убран из сравнения.`);
    } catch {
      setStatus('Не удалось обновить список сравнения.');
    }
  }

  return (
    <main className="wrap product-page">
      <a href="/">← В каталог</a>
      <h1>Сравнение гаджетов</h1>

      <section className="comparison" aria-label="Выбранные устройства">
        {devices === null && <p>Загрузка списка…</p>}

        {devices?.length === 0 && (
          <p>Вы ещё не выбрали устройства. Добавьте в каталоге от двух до трёх моделей одной категории.</p>
        )}

        {devices?.length === 1 && (
          <p>Добавьте ещё одно устройство той же категории, чтобы увидеть таблицу.</p>
        )}

        {devices?.length > 0 && (
          <ul id="selected-devices">
            {devices.map((device) => (
              <li key={deviceKey(device)}>
                {device.name}
                <button
                  type="button"
                  aria-label={`Убрать ${device.name} из сравнения`}
                  onClick={() => removeDevice(device)}
                >
                  Убрать
                </button>
              </li>
            ))}
          </ul>
        )}

        <p role="status">{status}</p>

        {devices?.length >= 2 && (
          <div className="table-scroll">
            <table>
              <caption>Характеристики выбранных устройств</caption>
              <thead>
                <tr>
                  <th scope="col">Характеристика</th>
                  {devices.map((device) => (
                    <th key={deviceKey(device)} scope="col">{device.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {characteristics.map(([label, format]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    {devices.map((device) => (
                      <td key={deviceKey(device)}>{format(device)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
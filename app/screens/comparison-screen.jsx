'use client';
import { ConfirmDialog } from '../components/actions';
import { useState } from 'react';
import { useSite } from '../components/use-site';
import { PageFrame, Photo, PhotoCredit } from '../components/site-ui';
import { productUrl } from '../components/site-utils.mjs';
import { comparisonRows, formatSpecification } from '../../lib/product-specs.mjs';
export default function ComparisonScreen() {
  const site = useSite();
  const { data, commit, setNotice, toggleCompare } = site;
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const [clearing, setClearing] = useState(false);
  function clearComparison() {
    if (commit({ ...data, comparison: [] }, ['comparison'])) {
      setOnlyDifferences(false);
      setNotice('Список сравнения очищен.');
    }
  }
  const compared = data?.products.filter((p) => data.comparison.includes(p.id)) || [];
  const rows = comparisonRows(compared, site.categoryProfiles);
  const shownRows = onlyDifferences ? rows.filter((row) => row.different) : rows;
  return <PageFrame site={site} view='compare' title='Сравнение устройств' subtitle='Все важные параметры в одной таблице.'><section className="surface section-panel">{compared.length === 0 ? <div className="empty-state">Выберите в каталоге до трёх устройств одной категории. <a href="/">Открыть каталог →</a></div> : <>
        <div className="compare-summary"><p className="muted">Выбрано моделей: {compared.length} из 3</p><div className="button-row"><button onClick={() => setClearing(true)}>Очистить список</button><a href="/">Добавить устройство →</a></div></div>
        {compared.length === 1 && <div className="compare-single"><Photo product={compared[0]} /><div><a href={productUrl(compared[0])}>{compared[0].name}</a><button onClick={() => toggleCompare(compared[0])}>Убрать из сравнения</button></div></div>}
        {compared.length < 2 ? <p>Добавьте ещё одну модель этой категории. <a href="/">Выбрать устройство</a></p> : <>
          <div className="comparison-controls">
            <label><input type="checkbox" checked={onlyDifferences} onChange={(e) => setOnlyDifferences(e.target.checked)} />Только отличия</label>
            <span className="comparison-legend"><span aria-hidden="true">✓</span> Зелёным — преимущество по характеристике</span>
          </div>
          <p className="comparison-count muted" role="status">Показано характеристик: {shownRows.length} из {rows.length}</p>
          <div className="table-scroll comparison-scroll" tabIndex={0} aria-label="Таблица сравнения устройств"><table className="comparison-table">
            <caption className="visually-hidden">Сравнение характеристик устройств. Преимущества отмечены зелёным цветом и галочкой.</caption>
            <thead><tr><th scope="col"><span className="eyebrow">СРАВНЕНИЕ</span><strong>Характеристики</strong></th>{compared.map((p) => <th scope="col" key={p.id}>
              <div className="comparison-device"><a className="comparison-photo" href={productUrl(p)}><Photo product={p} /></a><PhotoCredit product={p} /><span className="eyebrow">{p.brand}</span><a className="comparison-device-name" href={productUrl(p)}>{p.name}</a><button className="remove-comparison" onClick={() => toggleCompare(p)} aria-label={'Убрать ' + p.name + ' из сравнения'}>Убрать</button></div>
            </th>)}</tr></thead>
            <tbody>{shownRows.map((field) => <tr key={field.key}>
              <th scope="row">{field.label}</th>
              {compared.map((p) => <td key={p.id} className={field.winners.includes(p.id) ? 'winning-cell' : ''}>
                <span className="comparison-value">{formatSpecification(p, field)}{field.winners.includes(p.id) && <span className="advantage-check" role="img" aria-label={field.advantage + ' среди выбранных моделей'} title={field.advantage + ' среди выбранных моделей'}>✓</span>}</span>
              </td>)}
            </tr>)}</tbody>
          </table></div>
          {!shownRows.length && <p className="empty-state">У выбранных устройств совпадают все заполненные характеристики.</p>}
        </>}
      </>}</section>{clearing && <ConfirmDialog title="Очистить сравнение?" message="Все выбранные модели будут убраны из списка." confirmLabel="Очистить список" onClose={() => setClearing(false)} onConfirm={() => { clearComparison(); setClearing(false); }} />}</PageFrame>;
}

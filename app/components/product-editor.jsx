'use client';

import { useEffect, useRef, useState } from 'react';
import { Dialog, Tabs } from './actions';
import { Photo, PhotoCredit } from './site-ui';
import { emptyProduct } from './site-utils.mjs';
import { allSpecifications, getSpecifications } from '../../lib/product-specs.mjs';
export default function ProductEditor({
  product,
  site,
  onClose
}) {
  const [draft, setDraft] = useState(() => ({
    ...emptyProduct,
    category: site.categories.includes(emptyProduct.category) ? emptyProduct.category : site.categories[0] || '',
    ...product,
    id: product?.id || crypto.randomUUID()
  }));
  const [tab, setTab] = useState('main');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [photos, setPhotos] = useState([]);
  const [photoQuery, setPhotoQuery] = useState('');
  const [photoStatus, setPhotoStatus] = useState('');
  const [searching, setSearching] = useState(false);
  const controller = useRef(null);
  useEffect(() => {
    controller.current?.abort();
    setPhotoQuery((draft.brand + ' ' + draft.name).trim());
    setPhotos([]);
    setPhotoStatus('');
    setSearching(false);
    return () => controller.current?.abort();
  }, [draft.name, draft.brand]);
  function image(value, credit = {}) {
    setDraft(current => ({
      ...current,
      image: value,
      imageAuthor: '',
      imageSource: '',
      imageLicense: '',
      imageLicenseUrl: '',
      ...credit
    }));
  }
  async function upload(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 700000) {
      setError('Выберите JPG, PNG или WebP до 700 КБ.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => image(reader.result);
    reader.onerror = () => setError('Не удалось прочитать файл.');
    reader.readAsDataURL(file);
  }
  async function searchPhotos() {
    if (!photoQuery.trim()) {
      setError('Укажите модель для поиска.');
      return;
    }
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setSearching(true);
    setPhotos([]);
    setPhotoStatus('');
    try {
      const response = await fetch('/api/photos?q=' + encodeURIComponent(photoQuery.trim()), {
        signal: current.signal
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (current.signal.aborted) return;
      setPhotos(result.photos);
      setPhotoStatus(result.photos.length ? 'Выберите фотографию вашей модели.' : 'Фото не найдены. Уточните запрос или загрузите файл.');
    } catch (err) {
      if (!current.signal.aborted) setPhotoStatus(err.message);
    } finally {
      if (controller.current === current) setSearching(false);
    }
  }
  async function save(event) {
    event.preventDefault();
    if (!draft.category || !draft.name.trim() || !draft.brand.trim() || draft.price === '') {
      setTab('main');
      setError('Заполните категорию, название, бренд и цену.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const payload = {
        ...draft,
        name: draft.name.trim(),
        brand: draft.brand.trim(),
        price: Number(draft.price),
        ...Object.fromEntries(allSpecifications.filter(field => field.type === 'number').map(field => [field.key, draft[field.key] == null || draft[field.key] === '' ? null : Number(draft[field.key])]))
      };
      const result = await site.requestAdmin({
        action: 'save',
        product: payload
      });
      const favorites = site.data.favorites.map(name => product && name === product.name ? payload.name : name);
      site.commit({
        ...site.data,
        products: result.products,
        reviews: result.reviews || site.data.reviews,
        favorites
      }, ['favorites', 'comparison']);
      await site.refreshAdmin();
      site.setNotice(product ? 'Изменения товара сохранены.' : 'Товар добавлен.');
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return <Dialog wide title={product ? 'Редактирование товара' : 'Новый товар'} onClose={onClose} busy={busy}>
  <Tabs label="Разделы редактора" value={tab} onChange={setTab} items={[['main', 'Основное'], ['specs', 'Характеристики'], ['photo', 'Фотография'], ['video', 'Видеообзор']]} />
  <form onSubmit={save}>
   {error && <p className="form-error" role="alert">{error}</p>}
   <div className="editor-panel" role="tabpanel" aria-label={tab}>
    {tab === 'main' && <div className="editor-grid">
     <label>Категория<select required value={draft.category} onChange={e => setDraft({
              ...draft,
              category: e.target.value
            })}>{!site.categories.length && <option value="">Сначала добавьте категорию</option>}{site.categories.map(name => <option key={name}>{name}</option>)}</select></label>
     <label>Название<input autoFocus value={draft.name} maxLength={100} required onChange={e => setDraft({
              ...draft,
              name: e.target.value
            })} /></label>
     <label>Бренд<input value={draft.brand} maxLength={100} required onChange={e => setDraft({
              ...draft,
              brand: e.target.value
            })} /></label>
     <label>Цена, ₸<input type="number" min="0" step="1" value={draft.price} required onChange={e => setDraft({
              ...draft,
              price: e.target.value
            })} /></label>
     <label className="full-width">Описание<textarea rows={4} maxLength={2000} value={draft.details} onChange={e => setDraft({
              ...draft,
              details: e.target.value
            })} /></label>
    </div>}
    {tab === 'specs' && <div className="editor-grid">{getSpecifications(draft.category, site.categoryProfiles).map(field => <label key={field.key}>{field.label}{field.unit ? ' (' + field.unit.trim() + ')' : ''}<input type={field.type} min={field.min} step={field.step} maxLength={100} value={draft[field.key] ?? ''} onChange={e => setDraft({
              ...draft,
              [field.key]: e.target.value
            })} /></label>)}</div>}
    {tab === 'photo' && <>
     <div className="photo-editor"><div><label>Ссылка на фотографию<input type="url" value={draft.image?.startsWith('data:') ? '' : draft.image || ''} onChange={e => image(e.target.value)} /></label><label>Загрузить JPG, PNG или WebP до 700 КБ<input type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} /></label>{draft.image && <button type="button" onClick={() => image('')}>Убрать фото</button>}</div><div className="photo-preview"><Photo product={draft} /><PhotoCredit product={draft} /></div></div>
     <section className="photo-search-panel"><h3>Wikimedia Commons</h3><div className="category-create"><label>Модель для поиска<input maxLength={160} value={photoQuery} onChange={e => setPhotoQuery(e.target.value)} /></label><button disabled={searching} type="button" onClick={searchPhotos}>{searching ? 'Поиск…' : 'Найти фото'}</button></div><p role="status" className="muted">{photoStatus}</p><div className="photo-results">{photos.map(photo => <article key={photo.imageSource} className="photo-result"><img src={photo.image} alt={photo.title} /><p>{photo.title}</p><PhotoCredit product={photo} /><button type="button" onClick={() => {
                  image(photo.image, {
                    imageAuthor: photo.imageAuthor,
                    imageSource: photo.imageSource,
                    imageLicense: photo.imageLicense,
                    imageLicenseUrl: photo.imageLicenseUrl
                  });
                  setPhotos([]);
                  setPhotoStatus('Фото выбрано. Сохраните товар.');
                }}>Использовать фото</button></article>)}</div></section>
    </>}
    {tab === 'video' && <label>Ссылка на видеообзор YouTube<input type="url" placeholder="https://www.youtube.com/watch?v=..." value={draft.videoUrl || ''} onChange={e => setDraft({
            ...draft,
            videoUrl: e.target.value
          })} /></label>}
   </div>
   <footer className="dialog-actions"><button type="button" disabled={busy} onClick={onClose}>Отмена</button><button className="primary" disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить товар'}</button></footer>
  </form>
 </Dialog>;
}

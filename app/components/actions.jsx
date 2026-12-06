'use client';

import { useEffect, useId, useRef } from 'react';
export function Dialog({
  title,
  onClose,
  children,
  wide = false,
  busy = false
}) {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    const previousFocus = document.activeElement;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({
        preventScroll: true
      });
    };
  }, []);
  return <dialog ref={ref} className={'action-dialog' + (wide ? ' wide-dialog' : '')} aria-labelledby={titleId} onCancel={event => {
    event.preventDefault();
    if (!busy) onClose();
  }}>
  <header className="dialog-heading"><h2 id={titleId}>{title}</h2><button type="button" className="dialog-close" disabled={busy} aria-label="Закрыть окно" onClick={onClose}>×</button></header>
  <div className="dialog-body">{children}</div>
 </dialog>;
}
export function ConfirmDialog({
  title,
  message,
  onConfirm,
  onClose,
  busy = false,
  danger = false,
  confirmLabel = 'Подтвердить'
}) {
  return <Dialog title={title} onClose={onClose} busy={busy}>
  <p className="confirm-message">{message}</p>
  <div className="dialog-actions"><button disabled={busy} onClick={onClose}>Отмена</button><button disabled={busy} className={danger ? 'danger-button' : 'primary'} onClick={onConfirm}>{busy ? 'Подождите…' : confirmLabel}</button></div>
 </Dialog>;
}
export function Tabs({
  items,
  value,
  onChange,
  label
}) {
  function keyDown(event) {
    const index = items.findIndex(([key]) => key === value);
    const movement = {
      ArrowRight: 1,
      ArrowLeft: -1
    };
    let next;
    if (event.key in movement) next = (index + movement[event.key] + items.length) % items.length;else if (event.key === 'Home') next = 0;else if (event.key === 'End') next = items.length - 1;else return;
    event.preventDefault();
    event.currentTarget.querySelectorAll('[role=tab]')[next].focus();
    onChange(items[next][0]);
  }
  return <div className="section-tabs" role="tablist" aria-label={label} onKeyDown={keyDown}>
  {items.map(([key, name]) => <button type="button" role="tab" key={key} aria-selected={value === key} tabIndex={value === key ? 0 : -1} onClick={() => onChange(key)}>{name}</button>)}
 </div>;
}
export function Pagination({
  total,
  page,
  size,
  onChange
}) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages <= 1) return null;
  return <nav className="pagination" aria-label="Страницы списка">
  <button disabled={page <= 1} onClick={() => onChange(page - 1)}>← Назад</button><span aria-live="polite">{page} / {pages}</span><button disabled={page >= pages} onClick={() => onChange(page + 1)}>Далее →</button>
 </nav>;
}

// In-app dialogs and the undo toast: one place for every "are you sure?", so nothing uses the browser's own
// confirm(), alert() or prompt() popups.
//
//   confirmDialog({ title, message, confirmLabel, cancelLabel, danger, field }) -> Promise
//       resolves true when confirmed (or the typed text when `field` is given), false / null when cancelled.
//       Pass cancelLabel: null for a message with a single OK button, and dismissValue for what Escape and a tap
//       outside resolve to when that is not the same as cancelling.
//   alertDialog(title, message)   a message with one OK button
//   showToast(text, { undo, ms }) a toast; with `undo` it carries an Undo button for a few seconds
//
// Escape and a tap outside cancel. The dialog is its own layer, so it works on top of a sheet or page.

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const UNDO_MS = 6000;

let toastTimer = 0;

/** The shared toast. `undo` is a function; when given, an Undo button shows for `ms` and runs it once. */
export function showToast(text, { undo = null, ms = 2600 } = {}) {
  const t = document.getElementById('toast');
  if (!t) return;
  clearTimeout(toastTimer);
  t.textContent = '';
  const label = document.createElement('span');
  label.textContent = text;
  t.append(label);
  t.classList.toggle('has-action', Boolean(undo));
  if (undo) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-action';
    b.textContent = 'Undo';
    b.onclick = () => {
      clearTimeout(toastTimer);
      t.classList.remove('show');
      undo();
    };
    t.append(b);
  }
  t.classList.add('show');
  toastTimer = setTimeout(() => t.classList.remove('show'), undo ? Math.max(ms, UNDO_MS) : ms);
}

/**
 * Runs `action` now and offers an Undo for a few seconds. `undo` puts things back; it is not called unless
 * the person taps Undo.
 */
export function withUndo(text, undo) {
  showToast(text, { undo });
}

export function confirmDialog({
  title,
  message = '',
  detail = '',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  field = null, // { label, placeholder, maxLength, optional }
  dismissValue = field ? null : false,
} = {}) {
  return new Promise((resolve) => {
    const previous = document.activeElement;
    const id = 'dlg' + Math.random().toString(36).slice(2, 8);
    const wrap = document.createElement('div');
    wrap.className = 'dlg-backdrop';
    wrap.innerHTML = `<div class="dlg" role="${cancelLabel === null ? 'alertdialog' : 'dialog'}" aria-modal="true" aria-labelledby="${id}t"${message ? ` aria-describedby="${id}m"` : ''}>
      <h2 id="${id}t">${esc(title)}</h2>
      ${message ? `<p id="${id}m" class="dlg-message">${esc(message)}</p>` : ''}
      ${detail ? `<div class="dlg-detail">${esc(detail)}</div>` : ''}
      ${field ? `<label class="dlg-field"><span>${esc(field.label || '')}</span><textarea rows="2" maxlength="${Number(field.maxLength) || 200}" placeholder="${esc(field.placeholder || '')}"></textarea></label>` : ''}
      <div class="dlg-actions">
        ${cancelLabel === null ? '' : `<button type="button" class="btn" data-dlg="cancel">${esc(cancelLabel)}</button>`}
        <button type="button" class="btn ${danger ? 'danger-solid' : 'primary'}" data-dlg="ok">${esc(confirmLabel)}</button>
      </div></div>`;
    document.body.append(wrap);
    document.body.classList.add('dlg-open');
    const box = wrap.querySelector('.dlg');
    const input = wrap.querySelector('textarea');
    const ok = wrap.querySelector('[data-dlg="ok"]');
    const cancel = wrap.querySelector('[data-dlg="cancel"]');
    requestAnimationFrame(() => wrap.classList.add('show'));
    (input || (danger && cancel) || ok).focus();

    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      document.removeEventListener('keydown', onKey, true);
      wrap.remove();
      document.body.classList.remove('dlg-open');
      if (previous && previous.focus && document.contains(previous)) previous.focus({ preventScroll: true });
      resolve(value);
    };
    const accept = () => finish(field ? input.value.trim() : true);
    const refuse = () => finish(field ? null : false);
    const dismiss = () => finish(dismissValue);

    function onKey(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        dismiss();
      } else if (e.key === 'Tab') {
        const items = [...box.querySelectorAll('button, textarea')];
        const at = items.indexOf(document.activeElement);
        const next = e.shiftKey ? (at <= 0 ? items.length - 1 : at - 1) : at === items.length - 1 ? 0 : at + 1;
        e.preventDefault();
        items[next].focus();
      } else if (e.key === 'Enter' && !(input && e.target === input && e.shiftKey) && e.target !== cancel) {
        e.preventDefault();
        e.stopPropagation();
        accept();
      }
    }
    document.addEventListener('keydown', onKey, true);
    ok.onclick = accept;
    if (cancel) cancel.onclick = refuse;
    wrap.addEventListener('mousedown', (e) => {
      if (e.target === wrap && cancelLabel !== null) dismiss();
    });
  });
}

export const alertDialog = (title, message = '') => confirmDialog({ title, message, confirmLabel: 'OK', cancelLabel: null });

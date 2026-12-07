export function escapeHtml(value = '') {
  return String(value).replace(/[&<>'"]/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;',
  })[character]);
}

export function formatCurrency(value) {
  return new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(value);
}

export function formatDateTime(value) {
  return new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila',
  }).format(new Date(value));
}

export function statusClass(value) {
  return `status-${String(value).toLowerCase().replace(/\s+/g, '-')}`;
}

let toastTimer;
export function showToast(message) {
  const toast = document.querySelector('#toast');
  if (!toast) return;
  window.clearTimeout(toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = window.setTimeout(() => { toast.hidden = true; }, 3600);
}

export function openDialog(dialog, focusSelector = 'input, select, textarea, button') {
  if (!dialog) return;
  dialog.showModal();
  window.requestAnimationFrame(() => dialog.querySelector(focusSelector)?.focus());
}

export function closeDialog(dialog) {
  if (dialog?.open) dialog.close();
}

export function bindDialogDismiss(dialog) {
  dialog.querySelectorAll('[data-dialog-close]').forEach(button => {
    button.addEventListener('click', () => closeDialog(dialog));
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) closeDialog(dialog);
  });
}

export function confirmAction({ title, message, confirmLabel = 'Delete' }) {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'confirm-dialog';
    dialog.innerHTML = `
      <div class="dialog-header"><div><h2>${escapeHtml(title)}</h2></div><button class="dialog-close" type="button" aria-label="Close" data-cancel>&times;</button></div>
      <div class="dialog-body"><p class="confirm-copy">${escapeHtml(message)}</p></div>
      <div class="dialog-actions"><button class="button" type="button" data-cancel>Cancel</button><button class="button button-danger" type="button" data-confirm>${escapeHtml(confirmLabel)}</button></div>`;
    document.body.append(dialog);
    let settled = false;
    const finish = result => {
      if (settled) return;
      settled = true;
      dialog.close();
      dialog.remove();
      resolve(result);
    };
    dialog.querySelectorAll('[data-cancel]').forEach(button => button.addEventListener('click', () => finish(false)));
    dialog.querySelector('[data-confirm]').addEventListener('click', () => finish(true));
    dialog.addEventListener('cancel', event => { event.preventDefault(); finish(false); });
    dialog.showModal();
    dialog.querySelector('[data-confirm]').focus();
  });
}

export function emptyTableRow(columnCount, message = 'No records match the current filters.') {
  return `<tr class="empty-row"><td colspan="${columnCount}">${escapeHtml(message)}</td></tr>`;
}

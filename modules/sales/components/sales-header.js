import { icon } from './icons.js';
import { currentCashier } from '../data/sales-seed.js';
import { readSalesNotifications, markSalesNotificationsRead, salesNotificationsKey } from '../../../integration/services/sales-notifications.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const when = iso => new Date(iso).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' });

export function renderHeader(pageTitle) {
  const cashier = currentCashier();
  const header = document.querySelector('#sales-header');
  header.innerHTML = `<div class="breadcrumb"><span>Sales</span>${icon('chevron')}<span class="breadcrumb-current">${pageTitle}</span></div>
    <div class="header-actions">
      <div class="notifications">
        <button class="notification-button" type="button" aria-haspopup="true" aria-expanded="false" aria-controls="sales-notification-panel">
          ${icon('bell')}<span class="sr-only">Notifications</span><span class="notification-badge" hidden></span>
        </button>
        <section id="sales-notification-panel" class="notification-panel" aria-label="Notifications" hidden>
          <h2>Notifications</h2>
          <ul class="notification-list"></ul>
        </section>
      </div>
      <div class="profile"><span class="avatar" aria-hidden="true">${cashier.initials}</span><span><strong>${cashier.fullName}</strong><small>${cashier.role}</small></span></div>
    </div>`;

  const button = header.querySelector('.notification-button');
  const panel = header.querySelector('.notification-panel');
  const badge = header.querySelector('.notification-badge');
  const list = header.querySelector('.notification-list');

  function render() {
    const items = readSalesNotifications();
    const unread = items.filter(item => !item.read).length;
    badge.hidden = unread === 0;
    badge.textContent = unread > 9 ? '9+' : String(unread);
    button.querySelector('.sr-only').textContent = unread ? `Notifications, ${unread} unread` : 'Notifications';
    list.innerHTML = items.length
      ? items.slice(0, 10).map(item => `<li class="${item.read ? '' : 'is-unread'}">
          ${item.href ? `<a href="../${esc(item.href)}">` : '<div>'}
            <strong>${esc(item.title)}</strong>
            ${item.detail ? `<span>${esc(item.detail)}</span>` : ''}
            <small>${esc(when(item.at))}</small>
          ${item.href ? '</a>' : '</div>'}</li>`).join('')
      : '<li class="notification-empty">No notifications yet.</li>';
  }

  function setOpen(open) {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    // Opening shows which ones are new; they count as read from then on.
    if (open) markSalesNotificationsRead();
    else render();
  }

  button.addEventListener('click', () => setOpen(panel.hidden));
  document.addEventListener('click', event => { if (!panel.hidden && !header.querySelector('.notifications').contains(event.target)) setOpen(false); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !panel.hidden) { setOpen(false); button.focus(); } });
  // Another tab (e.g. Inventory confirming a receipt) added one.
  window.addEventListener('storage', event => { if (event.key === salesNotificationsKey && panel.hidden) render(); });
  render();
}

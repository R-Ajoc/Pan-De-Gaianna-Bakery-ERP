import { icon } from './icons.js';
import { clearSession } from '../../../core/auth/session.js';
import { getLoginUrl } from '../../../core/navigation/routes.js';

const navigation = [
  { id: 'dashboard', label: 'Dashboard', href: '../dashboard/dashboard.html', icon: 'dashboard' },
  { id: 'pos', label: 'Point of Sale', href: '../pos/pos.html', icon: 'pos' },
  { id: 'pre-orders', label: 'Pre-orders', href: '../pre-orders/pre-orders.html', icon: 'preorder' },
  { id: 'receipts', label: 'Receipts', href: '../receipts/receipts.html', icon: 'receipt' },
];

export function renderSidebar(activePage) {
  const aside = document.querySelector('#sales-sidebar');
  aside.innerHTML = `<a class="brand" href="../dashboard/dashboard.html" aria-label="Pan de Gianna Bakery Sales home"><span class="brand-mark">${icon('bread')}</span><span class="brand-name">Pan de Gianna Bakery</span></a><div class="workspace-name">Sales</div><nav aria-label="Sales navigation">${navigation.map(item => `<a class="nav-link ${activePage === item.id ? 'is-active' : ''}" href="${item.href}" ${activePage === item.id ? 'aria-current="page"' : ''}>${icon(item.icon)}<span>${item.label}</span>${activePage === item.id ? '<span class="active-dot"></span>' : ''}</a>`).join('')}</nav><div class="sidebar-bottom"><button class="logout-button" type="button">${icon('logout')}<span>Logout</span></button></div>`;
  aside.querySelector('.logout-button').addEventListener('click', () => {
    clearSession();
    window.location.replace(getLoginUrl('signed-out'));
  });
}

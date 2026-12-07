import { icon } from './icons.js';

const navigation = [
  { id: 'dashboard', label: 'Dashboard', href: '../dashboard/dashboard.html', icon: 'dashboard' },
  { id: 'pos', label: 'Point of Sale', href: '../pos/pos.html', icon: 'pos' },
  { id: 'pre-orders', label: 'Pre-orders', href: '../pre-orders/pre-orders.html', icon: 'preorder' },
  { id: 'receipts', label: 'Receipts', href: '../receipts/receipts.html', icon: 'receipt' },
];

export function renderSidebar(activePage) {
  const aside = document.querySelector('#sales-sidebar');
  aside.innerHTML = `<a class="brand" href="../dashboard/dashboard.html" aria-label="Pan De Gaianna Sales home"><span class="brand-mark">${icon('bread')}</span><span class="brand-name">Pan De Gaianna</span></a><div class="workspace-name">Sales</div><nav aria-label="Sales navigation">${navigation.map(item => `<a class="nav-link ${activePage === item.id ? 'is-active' : ''}" href="${item.href}" ${activePage === item.id ? 'aria-current="page"' : ''}>${icon(item.icon)}<span>${item.label}</span>${activePage === item.id ? '<span class="active-dot"></span>' : ''}</a>`).join('')}</nav>`;
}

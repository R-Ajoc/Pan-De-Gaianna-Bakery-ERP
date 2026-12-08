import { icon } from './purchasing-icons.js';

export const navigation = [
  { id: 'dashboard', label: 'Purchasing Overview', path: 'dashboard', icon: 'dashboard' },
  { id: 'requisitions', label: 'Requisitions', path: 'requisitions', icon: 'orders' },
  { id: 'purchase-orders', label: 'Purchase Orders', path: 'purchase-orders', icon: 'orders' },
  { id: 'reports', label: 'Reports', path: 'reports', icon: 'reports' },
  { id: 'settings', label: 'Data & Settings', path: 'settings', icon: 'settings' },
];

export function renderSidebar(activePage) {
  document.querySelector('#purchasing-sidebar').innerHTML = `
    <a class="brand" href="../dashboard/dashboard.html" aria-label="Pan De Gianna Purchasing home">
      <span class="brand-mark">${icon('bread')}</span>
      <span class="brand-name">Pan De Gianna</span>
    </a>
    <div class="workspace-name">Purchasing</div>
    <nav aria-label="Purchasing navigation">${navigation.map(item => `
      <a class="nav-link ${activePage === item.id ? 'is-active' : ''}" href="../${item.path}/${item.path}.html" ${activePage === item.id ? 'aria-current="page"' : ''}>
        ${icon(item.icon)}<span>${item.label}</span>${activePage === item.id ? '<span class="active-dot"></span>' : ''}
      </a>`).join('')}
    </nav>
    <div class="sidebar-bottom">
      <button class="logout-button" type="button" disabled title="Logout will be available when authentication is connected">${icon('logout')}<span>Logout</span></button>
    </div>`;
}

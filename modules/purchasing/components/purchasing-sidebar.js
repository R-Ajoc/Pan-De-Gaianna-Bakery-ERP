import { icon } from './purchasing-icons.js';

export const navigation = [
  { id: 'dashboard', label: 'Purchasing Overview', path: 'dashboard', icon: 'dashboard' },
  { id: 'purchase-orders', label: 'Purchase Orders', path: 'purchase-orders', icon: 'orders' },
  { id: 'suppliers', label: 'Suppliers', path: 'suppliers', icon: 'suppliers' },
  { id: 'reports', label: 'Reports', path: 'reports', icon: 'reports' },
  { id: 'settings', label: 'Data & Settings', path: 'settings', icon: 'settings' },
];

export function renderSidebar(activePage) {
  document.querySelector('#purchasing-sidebar').innerHTML = `
    <a class="brand" href="../dashboard/dashboard.html" aria-label="G.I.S. Purchasing home">
      <span class="brand-mark">G</span>
      <span class="brand-name"><strong>Pan De Gaianna</strong></span>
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

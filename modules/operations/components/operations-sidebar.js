import { icon } from './icons.js';

export const navigation = [
  { id: 'dashboard', label: 'Dashboard', path: 'dashboard', icon: 'dashboard' },
  { id: 'recipes', label: 'Recipes', path: 'recipes', icon: 'recipes' },
  { id: 'production-plans', label: 'Production Plans', path: 'production-plans', icon: 'plans' },
  { id: 'production-orders', label: 'Production Orders', path: 'production-orders', icon: 'orders' },
  { id: 'stock-requests', label: 'Sales Stock Requests', path: 'stock-requests', icon: 'orders' },
  { id: 'production-results', label: 'Production Results', path: 'production-results', icon: 'results' },
];

export function renderSidebar(activePage) {
  document.querySelector('#operations-sidebar').innerHTML = `
    <a class="brand" href="../dashboard/dashboard.html" aria-label="Pan De Gaianna Operations home">
      <span class="brand-mark">${icon('bread')}</span>
      <span class="brand-name">Pan De Gaianna</span>
    </a>
    <div class="workspace-name">Operations</div>
    <nav aria-label="Operations navigation">${navigation.map(item => `
      <a class="nav-link ${activePage === item.id ? 'is-active' : ''}" href="../${item.path}/${item.path}.html" ${activePage === item.id ? 'aria-current="page"' : ''}>
        ${icon(item.icon)}<span>${item.label}</span>${activePage === item.id ? '<span class="active-dot"></span>' : ''}
      </a>`).join('')}
    </nav>
    <div class="sidebar-bottom">
      <button class="logout-button" type="button" disabled title="Logout will be available when authentication is connected.">
        ${icon('logout')}<span>Logout</span>
      </button>
    </div>`;
}

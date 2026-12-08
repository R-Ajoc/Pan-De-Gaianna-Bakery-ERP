import { icon } from './icons.js';
import { clearSession } from '../../../core/auth/session.js';
import { getLoginUrl } from '../../../core/navigation/routes.js';

export const navigation = [
  { id: 'dashboard', label: 'Dashboard', path: 'dashboard', icon: 'dashboard' },
  { id: 'recipes', label: 'Recipe Management', path: 'recipes', icon: 'recipes' },
  { id: 'production-plans', label: 'Production Plans', path: 'production-plans', icon: 'plans' },
  { id: 'production-orders', label: 'Production Orders', path: 'production-orders', icon: 'orders' },
  { id: 'production-results', label: 'Production Results', path: 'production-results', icon: 'results' },
];

export function renderSidebar(activePage) {
  document.querySelector('#operations-sidebar').innerHTML = `
    <a class="brand" href="../dashboard/dashboard.html" aria-label="Pan De Gianna Operations home">
      <span class="brand-mark">${icon('bread')}</span>
      <span class="brand-name">Pan De Gianna</span>
    </a>
    <div class="workspace-name">Operations</div>
    <nav aria-label="Operations navigation">${navigation.map(item => `
      <a class="nav-link ${activePage === item.id ? 'is-active' : ''}" href="../${item.path}/${item.path}.html" ${activePage === item.id ? 'aria-current="page"' : ''}>
        ${icon(item.icon)}<span>${item.label}</span>${activePage === item.id ? '<span class="active-dot"></span>' : ''}
      </a>`).join('')}
    </nav>
    <div class="sidebar-bottom">
      <button class="logout-button" type="button">
        ${icon('logout')}<span>Logout</span>
      </button>
    </div>`;
  document.querySelector('#operations-sidebar .logout-button').addEventListener('click', () => {
    clearSession();
    window.location.replace(getLoginUrl('signed-out'));
  });
}

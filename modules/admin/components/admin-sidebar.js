import { icon } from './icons.js';
import { clearSession } from '../../../core/auth/session.js';
import { getLoginUrl } from '../../../core/navigation/routes.js';

export const navigation = [
  { id: 'dashboard', label: 'Dashboard', path: 'dashboard', icon: 'dashboard', group: 'Overview' },
  { id: 'users', label: 'User Accounts', path: 'users', icon: 'users', group: 'Administration' },
  { id: 'roles', label: 'Roles & Permissions', path: 'roles', icon: 'shield', group: 'Administration' },
  { id: 'audit-logs', label: 'Audit Logs', path: 'audit-logs', icon: 'audit', group: 'Administration' },
  { id: 'integrations', label: 'Integrations', path: 'integrations', icon: 'integrations', group: 'Administration' },
];

export function renderSidebar(activePage) {
  const groups = [...new Set(navigation.map(item => item.group))];
  const links = groups.map(group => `
    <div class="nav-group"><p class="nav-group-title">${group}</p>
      ${navigation.filter(item => item.group === group).map(item => `
        <a class="nav-link ${activePage === item.id ? 'is-active' : ''}" href="../${item.path}/${item.path}.html" ${activePage === item.id ? 'aria-current="page"' : ''}>
          ${icon(item.icon)}<span>${item.label}</span>${item.badge ? `<span class="nav-badge">${item.badge}</span>` : ''}
        </a>`).join('')}
    </div>`).join('');

  document.querySelector('#admin-sidebar').innerHTML = `
    <a class="brand" href="../dashboard/dashboard.html" aria-label="Pan De Gaianna Admin home">
      <span class="brand-mark">${icon('bread')}</span><span class="brand-name">Pan De Gianna</span>
    </a>
    <div class="workspace-name">Administration</div>
    <nav aria-label="Administration navigation">${links}</nav>
    <div class="sidebar-bottom"><button class="logout-button" type="button">${icon('logout')}<span>Logout</span></button></div>`;
  document.querySelector('#admin-sidebar .logout-button').addEventListener('click', () => {
    clearSession();
    window.location.replace(getLoginUrl('signed-out'));
  });
}

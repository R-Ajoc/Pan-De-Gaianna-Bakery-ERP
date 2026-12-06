import { icon } from './icons.js';

export const navigation = [
  { id: 'dashboard', label: 'Dashboard', path: 'dashboard', icon: 'dashboard', group: 'Overview' },
  { id: 'approvals', label: 'Approvals', path: 'approvals', icon: 'approvals', group: 'Overview', badge: '3' },
  { id: 'users', label: 'User Accounts', path: 'users', icon: 'users', group: 'Administration' },
  { id: 'roles', label: 'Roles & Permissions', path: 'roles', icon: 'shield', group: 'Administration' },
  { id: 'catalog', label: 'Product Catalog', path: 'catalog', icon: 'catalog', group: 'Administration' },
  { id: 'suppliers', label: 'Suppliers', path: 'suppliers', icon: 'suppliers', group: 'Administration' },
  { id: 'configuration', label: 'Configuration', path: 'configuration', icon: 'settings', group: 'Administration' },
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
      <span class="brand-mark">${icon('bread')}</span><span class="brand-name">Pan De Gaianna</span>
    </a>
    <div class="workspace-name">Administration</div>
    <nav aria-label="Administration navigation">${links}</nav>
    <div class="sidebar-bottom"><button class="logout-button" type="button" disabled title="Logout will be available when authentication is connected.">${icon('logout')}<span>Logout</span></button></div>`;
}

// Shared sidebar for the Manager account (Overview + Inventory + Purchasing).
import { clearSession } from '../../core/auth/session.js';
import { requireRoleAccess } from '../../core/auth/route-guard.js';
import { getLoginUrl } from '../../core/navigation/routes.js';
// Links are resolved from this file's location, so the sidebar works from any module/page depth.

const modulesRoot = new URL('../../modules/', import.meta.url);

const paths = {
  bread: '<path d="M5 10a4 4 0 0 1 0-8h14a4 4 0 0 1 0 8v10H5Z"/><path d="m9 6 1 3m4-3 1 3"/>',
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  orders: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v4H9Zm0 9h6m-6 4h6"/>',
  reports: '<path d="M4 20V10m5 10V4m6 16v-7m5 7V7"/>',
  logout: '<path d="M10 4H4v16h6m4-12 4 4-4 4m-6-4h12"/>',
  box: '<path d="m3 8 9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6m-6 4h6"/>',
  loaf: '<path d="M3 13h18M5 13v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4M8 13V9a4 4 0 0 1 8 0v4"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>',
};

function icon(name) {
  return `<svg class="ms-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.orders}</svg>`;
}

export const navigationGroups = [
  {
    label: 'Overview',
    items: [
      { id: 'manager-dashboard', label: 'Manager Dashboard', href: 'manager/dashboard/dashboard.html', icon: 'dashboard' },
    ],
  },
  {
    label: 'Inventory',
    items: [
      { id: 'ingredient-stock', label: 'Ingredient Stock', href: 'inventory/IngredientStock/IngredientStock.html', icon: 'box' },
      { id: 'ingredients-db', label: 'Ingredients Database', href: 'inventory/IngredientsDB/IngredientsDB.html', icon: 'database' },
      { id: 'products-db', label: 'Products Database', href: 'inventory/ProductsDB/ProductsDB.html', icon: 'tag' },
      { id: 'batch-deduction', label: 'Batch Deduction', href: 'inventory/batch_deduction_dashboard/BatchDeduction.html', icon: 'receipt' },
      { id: 'product-stock', label: 'Product Stock', href: 'inventory/ProductStock/ProductStock.html', icon: 'loaf' },
      { id: 'reorder', label: 'Reorder Alert', href: 'inventory/Reorder/Reorder.html', icon: 'bell' },
    ],
  },
  {
    label: 'Purchasing',
    items: [
      { id: 'dashboard', label: 'Purchasing Overview', href: 'purchasing/dashboard/dashboard.html', icon: 'dashboard' },
      { id: 'requisitions', label: 'Requisitions', href: 'purchasing/requisitions/requisitions.html', icon: 'orders' },
      { id: 'purchase-orders', label: 'Purchase Orders', href: 'purchasing/purchase-orders/purchase-orders.html', icon: 'orders' },
      { id: 'reports', label: 'Reports', href: 'purchasing/reports/reports.html', icon: 'reports' },
    ],
  },
];

const url = href => new URL(href, modulesRoot).href;

// Inventory pages print a fixed "Bakery Manager" profile in their header; show who is signed in.
function showSignedInUser(user) {
  const initials = user.fullName.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  for (const name of document.querySelectorAll('header p')) {
    if (name.textContent.trim() !== 'Bakery Manager') continue;
    name.textContent = user.fullName;
    const avatar = [...name.closest('div, header').parentElement.querySelectorAll('span')].find(span => span.textContent.trim() === 'BM');
    if (avatar) avatar.textContent = initials;
  }
}

export function renderManagerSidebar(activeId, target = '#manager-sidebar') {
  // Inventory and Purchasing are the Manager's workspace (System Admin can open everything).
  const user = requireRoleAccess(['ROL-02']);
  if (!user) return;
  showSignedInUser(user);
  const el = document.querySelector(target);
  if (!el) return;
  el.innerHTML = `
    <a class="ms-brand" href="${url(navigationGroups[0].items[0].href)}" aria-label="Pan De Gianna home">
      <span class="ms-brand-mark">${icon('bread')}</span>
      <span class="ms-brand-name">Pan De Gianna</span>
    </a>
    ${navigationGroups.map(group => `
      <div class="ms-workspace-name">${group.label}</div>
      <nav aria-label="${group.label} navigation">${group.items.map(item => `
        <a class="ms-nav-link ${activeId === item.id ? 'is-active' : ''}" href="${url(item.href)}" ${activeId === item.id ? 'aria-current="page"' : ''}>
          ${icon(item.icon)}<span>${item.label}</span>${activeId === item.id ? '<span class="ms-active-dot"></span>' : ''}
        </a>`).join('')}
      </nav>`).join('')}
    <div class="ms-sidebar-bottom">
      <button class="ms-logout" type="button">${icon('logout')}<span>Logout</span></button>
    </div>`;
  el.querySelector('.ms-logout').addEventListener('click', () => {
    clearSession();
    window.location.replace(getLoginUrl('signed-out'));
  });
}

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

export const moduleNavigation = Object.freeze([
  Object.freeze({
    id: 'sales', label: 'Sales', icon: 'sales', items: Object.freeze([
      { id: 'sales-dashboard', label: 'Dashboard', path: 'sales/dashboard/dashboard.html' },
      { id: 'sales-pos', label: 'Point of Sale', path: 'sales/pos/pos.html' },
      { id: 'sales-pre-orders', label: 'Pre-orders', path: 'sales/pre-orders/pre-orders.html' },
      { id: 'sales-receipts', label: 'Receipts', path: 'sales/receipts/receipts.html' },
    ]),
  }),
  Object.freeze({
    id: 'inventory', label: 'Inventory', icon: 'inventory', items: Object.freeze([
      { id: 'inventory-ingredient-stock', label: 'Ingredient Stock', path: 'inventory/IngredientStock/IngredientStock.html' },
      { id: 'inventory-ingredients-db', label: 'Ingredients Database', path: 'inventory/IngredientsDB/IngredientsDB.html' },
      { id: 'inventory-products-db', label: 'Products Database', path: 'inventory/ProductsDB/ProductsDB.html' },
      { id: 'inventory-batch-deduction', label: 'Batch Deduction', path: 'inventory/batch_deduction_dashboard/BatchDeduction.html' },
      { id: 'inventory-product-stock', label: 'Product Stock', path: 'inventory/ProductStock/ProductStock.html' },
      { id: 'inventory-reorder', label: 'Reorder Alert', path: 'inventory/Reorder/Reorder.html' },
    ]),
  }),
  Object.freeze({
    id: 'purchasing', label: 'Purchasing', icon: 'purchasing', items: Object.freeze([
      { id: 'purchasing-dashboard', label: 'Overview', path: 'purchasing/dashboard/dashboard.html' },
      { id: 'purchasing-requisitions', label: 'Requisitions', path: 'purchasing/requisitions/requisitions.html' },
      { id: 'purchasing-orders', label: 'Purchase Orders', path: 'purchasing/purchase-orders/purchase-orders.html' },
      { id: 'purchasing-reports', label: 'Reports', path: 'purchasing/reports/reports.html' },
    ]),
  }),
  Object.freeze({
    id: 'operations', label: 'Operations', icon: 'operations', items: Object.freeze([
      { id: 'operations-dashboard', label: 'Dashboard', path: 'operations/dashboard/dashboard.html' },
      { id: 'operations-recipes', label: 'Recipe Management', path: 'operations/recipes/recipes.html' },
      { id: 'operations-production-plans', label: 'Production Plans', path: 'operations/production-plans/production-plans.html' },
      { id: 'operations-production-orders', label: 'Production Orders', path: 'operations/production-orders/production-orders.html' },
      { id: 'operations-production-results', label: 'Production Results', path: 'operations/production-results/production-results.html' },
    ]),
  }),
  Object.freeze({
    id: 'finance', label: 'Finance', icon: 'finance', items: Object.freeze([
      { id: 'finance-approvals', label: 'Approvals', path: 'finance/approvals/approvals.html' },
      { id: 'finance-cash', label: 'Cash on Hand', path: 'finance/cash/cash.html' },
      { id: 'finance-reports', label: 'Reports', path: 'finance/reports/reports.html' },
    ]),
  }),
  Object.freeze({
    id: 'hr', label: 'Human Resources', icon: 'hr', items: Object.freeze([
      { id: 'hr-overview', label: 'Overview', path: 'hr/index.html' },
      { id: 'hr-employees', label: 'Employee Directory', path: 'hr/employees/employees.html' },
      { id: 'hr-attendance', label: 'Attendance & Shifts', path: 'hr/attendance/attendance.html' },
      { id: 'hr-leave', label: 'Leave Requests', path: 'hr/leave/leave.html' },
      { id: 'hr-payroll', label: 'Payroll', path: 'hr/payroll/payroll.html' },
      { id: 'hr-branches', label: 'Branches', path: 'hr/branches.html' },
      // A System Admin page of its own (not an embedded HR page): only the System Admin manages pay rates.
      { id: 'hr-wage-rates', label: 'Daily Wage Rates', path: 'admin/wage-rates/wage-rates.html', adminPage: true },
    ]),
  }),
]);

// Module pages shown inside the Admin module viewer (Admin's own pages open directly instead).
export function findModulePage(pageId) {
  for (const module of moduleNavigation) {
    const item = module.items.find(candidate => candidate.id === pageId && !candidate.adminPage);
    if (item) return { module, item };
  }
  return null;
}

function accordionMarkup({ id, label, icon: iconName, items }, activePage, hrefForItem) {
  const isActive = items.some(item => item.id === activePage);
  const panelId = `admin-nav-${id}`;
  return `
    <div class="nav-accordion" data-nav-accordion>
      <button class="nav-link nav-accordion-trigger ${isActive ? 'is-active' : ''}" type="button" aria-expanded="false" aria-controls="${panelId}">
        ${icon(iconName)}<span>${label}</span>${icon('chevron', 'nav-accordion-chevron')}
      </button>
      <div id="${panelId}" class="nav-submenu" aria-label="${label} pages" hidden>
        ${items.map(item => `
          <a class="nav-submenu-link ${activePage === item.id ? 'is-active' : ''}" href="${hrefForItem(item)}" ${activePage === item.id ? 'aria-current="page"' : ''}>
            <span>${item.label}</span>
          </a>`).join('')}
      </div>
    </div>`;
}

function bindAccordions(sidebar) {
  const accordions = [...sidebar.querySelectorAll('[data-nav-accordion]')];
  const hoverQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
  let hoverCloseTimer = null;

  function positionFlyout(accordion) {
    const panel = accordion.querySelector('.nav-submenu');
    if (window.matchMedia('(max-width: 700px)').matches) {
      panel.style.removeProperty('--flyout-top');
      return;
    }
    const trigger = accordion.querySelector('.nav-accordion-trigger');
    const triggerRect = trigger.getBoundingClientRect();
    const availableTop = Math.max(12, window.innerHeight - panel.offsetHeight - 12);
    panel.style.setProperty('--flyout-top', `${Math.min(triggerRect.top, availableTop)}px`);
  }

  function setExpanded(accordion, expanded) {
    const trigger = accordion.querySelector('.nav-accordion-trigger');
    const panel = accordion.querySelector('.nav-submenu');
    trigger.setAttribute('aria-expanded', String(expanded));
    panel.hidden = !expanded;
    if (expanded) positionFlyout(accordion);
  }

  function closeOthers(current) {
    accordions.forEach(accordion => {
      if (accordion !== current) setExpanded(accordion, false);
    });
  }

  accordions.forEach(accordion => {
    const trigger = accordion.querySelector('.nav-accordion-trigger');
    accordion.addEventListener('mouseenter', () => {
      if (!hoverQuery.matches) return;
      window.clearTimeout(hoverCloseTimer);
      closeOthers(accordion);
      setExpanded(accordion, true);
    });
    accordion.addEventListener('mouseleave', () => {
      if (!hoverQuery.matches) return;
      window.clearTimeout(hoverCloseTimer);
      hoverCloseTimer = window.setTimeout(() => setExpanded(accordion, false), 140);
    });
    trigger.addEventListener('click', event => {
      window.clearTimeout(hoverCloseTimer);
      if (hoverQuery.matches && event.detail > 0) {
        closeOthers(accordion);
        setExpanded(accordion, true);
        return;
      }
      const willExpand = trigger.getAttribute('aria-expanded') !== 'true';
      closeOthers(accordion);
      setExpanded(accordion, willExpand);
    });
  });

  document.addEventListener('click', event => {
    if (!sidebar.contains(event.target)) closeOthers(null);
  });

  const repositionOpenFlyout = () => {
    const openAccordion = accordions.find(accordion => accordion.querySelector('.nav-accordion-trigger').getAttribute('aria-expanded') === 'true');
    if (openAccordion) positionFlyout(openAccordion);
  };
  sidebar.addEventListener('scroll', repositionOpenFlyout, { passive: true });
  window.addEventListener('resize', repositionOpenFlyout);

  sidebar.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const accordion = event.target.closest('[data-nav-accordion]');
    if (!accordion) return;
    const trigger = accordion.querySelector('.nav-accordion-trigger');
    if (trigger.getAttribute('aria-expanded') !== 'true') return;
    setExpanded(accordion, false);
    trigger.focus();
  });
}

export function renderSidebar(activePage) {
  const primaryNavigation = navigation.filter(item => item.group === 'Overview');
  const administrationNavigation = navigation.filter(item => item.group === 'Administration');
  const overviewLinks = primaryNavigation.map(item => `
    <a class="nav-link ${activePage === item.id ? 'is-active' : ''}" href="../${item.path}/${item.path}.html" ${activePage === item.id ? 'aria-current="page"' : ''}>
      ${icon(item.icon)}<span>${item.label}</span>${item.badge ? `<span class="nav-badge">${item.badge}</span>` : ''}
    </a>`).join('');
  const administration = {
    id: 'administration',
    label: 'Administration',
    icon: 'shield',
    items: administrationNavigation,
  };
  const moduleLinks = [
    accordionMarkup(administration, activePage, item => `../${item.path}/${item.path}.html`),
    ...moduleNavigation.map(module => accordionMarkup(module, activePage, item => item.adminPage
      ? `../${item.path.replace(/^admin\//, '')}`
      : `../module/module.html?page=${encodeURIComponent(item.id)}`)),
  ].join('');

  const sidebar = document.querySelector('#admin-sidebar');
  sidebar.innerHTML = `
    <a class="brand" href="../dashboard/dashboard.html" aria-label="Pan De Gaianna Admin home">
      <span class="brand-mark">${icon('bread')}</span><span class="brand-name">Pan De Gianna</span>
    </a>
    <nav aria-label="Administration navigation">
      <div class="nav-group"><p class="nav-group-title">Overview</p>${overviewLinks}</div>
      <div class="nav-group nav-module-group"><p class="nav-group-title">Modules</p>${moduleLinks}</div>
    </nav>
    <div class="sidebar-bottom"><button class="logout-button" type="button">${icon('logout')}<span>Logout</span></button></div>`;

  bindAccordions(sidebar);
  sidebar.querySelector('.logout-button').addEventListener('click', () => {
    clearSession();
    window.location.replace(getLoginUrl('signed-out'));
  });
}

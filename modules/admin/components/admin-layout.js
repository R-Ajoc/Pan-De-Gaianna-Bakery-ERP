import { renderSidebar } from './admin-sidebar.js';
import { renderHeader } from './admin-header.js';
import { icon } from './icons.js';

export function initializeAdminLayout(page, title) {
  renderSidebar(page);
  renderHeader(title);
}

export function renderPlaceholder({ page, title, description, symbol }) {
  initializeAdminLayout(page, title);
  document.querySelector('#main-content').innerHTML = `
    <div class="page-heading"><div><h1>${title}</h1><p class="page-description">${description}</p></div></div>
    <section class="empty-state" aria-labelledby="empty-title"><span class="empty-icon">${icon(symbol)}</span>
      <h2 id="empty-title">Ready for integration</h2>
      <p>This route and its shared Administration layout are in place. Connect its agreed data contract and permissions next.</p>
      <a class="text-link" href="../dashboard/dashboard.html">Back to dashboard ${icon('arrow')}</a>
    </section>`;
}

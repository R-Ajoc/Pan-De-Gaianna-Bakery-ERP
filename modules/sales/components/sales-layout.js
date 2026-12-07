import { renderSidebar } from './sales-sidebar.js';
import { renderHeader } from './sales-header.js';
import { icon } from './icons.js';

export function initializeLayout(page, title) {
  renderSidebar(page);
  renderHeader(title);
}

export function renderPlaceholder({ page, title, description, symbol }) {
  initializeLayout(page, title);
  document.querySelector('#main-content').innerHTML = `<div class="page-heading"><div><h1>${title}</h1><p class="page-description">${description}</p></div></div><section class="empty-state" aria-labelledby="pending-title"><span class="empty-icon">${icon(symbol)}</span><h2 id="pending-title">Pending implementation</h2><p>This Sales workflow is planned for a later development phase.</p><a class="button button-primary" href="../dashboard/dashboard.html">Return to dashboard ${icon('arrow')}</a></section>`;
}

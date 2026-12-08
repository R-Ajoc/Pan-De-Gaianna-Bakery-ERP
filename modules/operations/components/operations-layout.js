import { renderSidebar } from './operations-sidebar.js';
import { renderHeader } from './operations-header.js';
import { icon } from './icons.js';

export function initializeLayout(page, title) {
  renderSidebar(page);
  renderHeader(title);
}

export function renderPlaceholder({ page, title, description, symbol }) {
  initializeLayout(page, title);
  document.querySelector('#main-content').innerHTML = `
    <div class="page-heading"><div><h1>${title}</h1><p class="page-description">${description}</p></div></div>
    <section class="empty-state" aria-labelledby="empty-title"><span class="empty-icon">${icon(symbol)}</span>
      <h2 id="empty-title">Coming soon</h2>
      <p>This feature will be available in a later phase.</p>
      <a class="text-link" href="../dashboard/dashboard.html">Back to dashboard ${icon('arrow')}</a>
    </section>`;
}

window.addEventListener('storage',event=>{if(event.key==='pan-de-gaianna.operations.recipe-workflow.v1')location.reload();});

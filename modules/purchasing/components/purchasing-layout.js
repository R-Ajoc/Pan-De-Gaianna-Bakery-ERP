import { renderSidebar } from './purchasing-sidebar.js';
import { renderHeader } from './purchasing-header.js';

export function initializeLayout(page, title) {
  renderSidebar(page);
  renderHeader(title);
}

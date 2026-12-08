import { renderSidebar } from './admin-sidebar.js';
import { renderHeader } from './admin-header.js';

export function initializeAdminLayout(page, title) {
  renderSidebar(page);
  renderHeader(title);
}

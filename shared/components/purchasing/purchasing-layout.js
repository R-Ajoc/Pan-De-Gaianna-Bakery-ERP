import { renderManagerSidebar } from '../manager-sidebar.js';
import { renderHeader } from './purchasing-header.js';

export function initializeLayout(page, title) {
  renderManagerSidebar(page, '#manager-sidebar');
  renderHeader(title);
}

import { renderManagerSidebar, navigationGroups } from '../../../shared/components/manager-sidebar.js';

// Purchasing now uses the shared Manager sidebar (Inventory links above Purchasing links).
export const navigation = navigationGroups.find(group => group.label === 'Purchasing').items;

export function renderSidebar(activePage) {
  renderManagerSidebar(activePage, '#purchasing-sidebar');
}

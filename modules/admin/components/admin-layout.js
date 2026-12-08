import { renderSidebar } from './admin-sidebar.js';
import { renderHeader } from './admin-header.js';
import { requireRoleAccess } from '../../../core/auth/route-guard.js';

export function initializeAdminLayout(page, title) {
  const user = requireRoleAccess(['ROL-01']);
  if (!user) return null;
  renderSidebar(page);
  renderHeader(title);
  return user;
}

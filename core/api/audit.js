// Reports a business event to the server's audit log (Admin → Audit Logs). Fire-and-forget: a failed
// report never blocks the action itself. Does nothing without the backend (static server, Node tests).
import { backendConnected } from './backend.js';
import { getCurrentUser } from '../auth/session.js';

export function recordAudit(action, module, recordId = '', description = '', result = 'Success') {
  if (!backendConnected()) return;
  try {
    const user = getCurrentUser();
    fetch('/api/audit', {
      method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user: user?.fullName || 'System Integration', role: user?.role || 'System', action, module, recordId, description, result }),
    }).catch(() => {});
  } catch { /* never block the caller */ }
}

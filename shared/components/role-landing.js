import { requireRoleAccess } from '../../core/auth/route-guard.js';
import { clearSession } from '../../core/auth/session.js';
import { getLoginUrl } from '../../core/navigation/routes.js';

const page = document.body;
const user = requireRoleAccess([page.dataset.roleId]);

// A module whose real pages exist sends its staff straight there (data-module-home on <body>).
if (user && page.dataset.moduleHome) {
  window.location.replace(new URL(page.dataset.moduleHome, window.location.href).href);
} else if (user) {
  const initials = user.fullName.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  document.querySelector('#landing-name').textContent = user.fullName;
  document.querySelector('#landing-role').textContent = user.role;
  document.querySelector('#landing-avatar').textContent = initials;
  page.classList.remove('auth-pending');

  document.querySelector('#landing-logout').addEventListener('click', () => {
    clearSession();
    window.location.replace(getLoginUrl('signed-out'));
  });
}

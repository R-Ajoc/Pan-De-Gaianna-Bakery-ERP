import { initializeAdminLayout } from '../components/admin-layout.js';
import { getAdminDashboard, runHrSync } from '../data/admin-repository.js';
import { icon } from '../components/icons.js';

initializeAdminLayout('dashboard', 'Admin Dashboard');

const dashboard = getAdminDashboard();

document.querySelector('#admin-kpis').innerHTML = dashboard.kpis.map(item => `
  <article class="stat-card tone-${item.tone}"><span>${item.label}</span><strong>${item.value}</strong></article>`).join('');

function renderTask(item, completed = false) {
  return `<li class="task-row"><div><strong>${item.title}</strong><small>${item.detail}</small></div>${completed
    ? `<span class="status-badge tone-success">${item.value}</span>`
    : `<a class="button button-secondary" href="${item.href}">${item.action}${icon('arrow')}</a>`}</li>`;
}

document.querySelector('#attention-list').innerHTML = dashboard.attention.map(item => renderTask(item)).join('');
document.querySelector('#automated-list').innerHTML = dashboard.automated.map(item => renderTask(item, true)).join('');

const toast = document.querySelector('#toast');
document.querySelector('#run-hr-sync').addEventListener('click', () => {
  const result = runHrSync();
  toast.hidden = false;
  toast.textContent = result.message || (result.ok ? 'HR synchronization finished.' : 'HR synchronization failed.');
  window.setTimeout(() => { toast.hidden = true; }, 4500);
});

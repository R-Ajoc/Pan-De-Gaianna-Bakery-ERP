import { requireRoleAccess } from '../../../core/auth/route-guard.js';
import { getCurrentUser, clearSession } from '../../../core/auth/session.js';
import { getLoginUrl } from '../../../core/navigation/routes.js';
import { icon } from './icons.js';
import { loadSampleData, removeSampleData } from '../data/sample-data.js';

export const find = selector => document.querySelector(selector);
export const peso = value => Number(value || 0).toLocaleString('en-PH', {style: 'currency', currency: 'PHP'});
export const dateTime = iso => iso ? new Date(iso).toLocaleString('en-PH', {timeZone: 'Asia/Manila'}) : '—';

export function el(tag, text = '', className = '') {
  const node = document.createElement(tag);
  if (text !== '') node.textContent = text;
  if (className) node.className = className;
  return node;
}
export function button(label, onClick, className = 'secondary') {
  const node = el('button', label, `button ${className}`);
  node.type = 'button'; node.addEventListener('click', onClick);
  return node;
}
export function table(headers, rows) {
  const wrap = el('div', '', 'scroll'), node = el('table', '', 'table'), head = el('tr'), body = el('tbody'), thead = el('thead');
  for (const [label, className] of headers) head.append(el('th', label, className || ''));
  for (const row of rows) {
    const tr = el('tr');
    row.forEach((value, index) => {
      const td = el('td', '', headers[index][1] || '');
      td.append(value instanceof Node ? value : document.createTextNode(String(value ?? '—')));
      tr.append(td);
    });
    body.append(tr);
  }
  thead.append(head); node.append(thead, body); wrap.append(node);
  return wrap;
}
export function feedback(text, isError = false) {
  const node = find('#feedback');
  node.textContent = text; node.hidden = false; node.classList.toggle('error', isError);
}
// Run an action, show its result and re-render; errors are shown instead of thrown.
export function perform(action, success, render) {
  try { action(); feedback(success); render(); } catch (error) { feedback(error.message, true); }
}
// Finance-only layout, matching the Operations sidebar + header pattern.
const pages = [['approvals', 'Approvals'], ['cash', 'Cash on hand'], ['reports', 'Reports']];
const nameKey = 'pan-de-gaianna.finance.user';
const initials = name => name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0].toUpperCase()).join('') || '?';

export function initPage(current) {
  // Finance Staff and the Manager (System Admin can open everything).
  requireRoleAccess(['ROL-04', 'ROL-02']);
  const title = pages.find(([slug]) => slug === current)?.[1] || 'Finance';
  find('#finance-sidebar').innerHTML = `
    <a class="brand" href="../approvals/approvals.html" aria-label="Pan De Gaianna Finance home">
      <span class="brand-mark">${icon('bread')}</span><span class="brand-name">Pan De Gaianna</span>
    </a>
    <div class="workspace-name">Finance</div>
    <nav aria-label="Finance navigation">${pages.map(([slug, label]) => `
      <a class="nav-link ${slug === current ? 'is-active' : ''}" href="../${slug}/${slug}.html" ${slug === current ? 'aria-current="page"' : ''}>
        ${icon(slug)}<span>${label}</span>${slug === current ? '<span class="active-dot"></span>' : ''}
      </a>`).join('')}
    </nav>
    <div class="sidebar-bottom">
      <button class="sample-button" id="load-sample" type="button">Load sample data</button>
      <button class="sample-button" id="remove-sample" type="button">Remove sample data</button>
      <button class="logout-button" type="button">${icon('logout')}<span>Logout</span></button>
    </div>`;
  // No login exists yet: the person types their name once; it is kept in this browser
  // and saved on every action so self-approval is blocked.
  find('#finance-header').innerHTML = `
    <div class="breadcrumb"><span>Finance</span>${icon('chevron')}<span class="breadcrumb-current">${title}</span></div>
    <div class="header-right">
      <div class="profile"><span class="avatar" id="user-initials" aria-hidden="true">?</span>
        <span><label class="sr-only" for="user-name">Your name</label><input id="user-name" class="profile-name" maxlength="80" placeholder="Enter your name" autocomplete="name"><small>Finance · required to act</small></span>
      </div>
    </div>`;
  find('#load-sample').addEventListener('click', () => {
    if (!confirm('Load the bakery sample data? This replaces all Finance records saved in this browser.')) return;
    try { loadSampleData(); location.reload(); } catch (error) { feedback(`Sample data was not loaded: ${error.message}`, true); }
  });
  find('#remove-sample').addEventListener('click', () => {
    if (!confirm('Remove the sample data? This deletes all Finance records saved in this browser.')) return;
    try { removeSampleData(); location.reload(); } catch (error) { feedback(`Sample data was not removed: ${error.message}`, true); }
  });
  find('#finance-sidebar .logout-button')?.addEventListener('click', () => { clearSession(); location.replace(getLoginUrl('signed-out')); });
  const input = find('#user-name'), badge = find('#user-initials');
  input.value = globalThis.localStorage?.getItem(nameKey) || '';
  // Signed in: the approver is the signed-in user (used for the no-self-approval rule and records).
  const signedIn = getCurrentUser();
  if (signedIn) {
    input.value = signedIn.fullName;
    input.readOnly = true;
    globalThis.localStorage?.setItem(nameKey, signedIn.fullName);
  }
  badge.textContent = initials(input.value);
  input.addEventListener('input', () => { badge.textContent = initials(input.value); });
  input.addEventListener('change', () => globalThis.localStorage?.setItem(nameKey, input.value.trim()));
}
export const currentName = () => find('#user-name').value.trim();

export function field(form, label, input) { const wrap = el('label', label); wrap.append(input); form.append(wrap); return input; }
export function input(type = 'text', attributes = {}) { const node = el('input'); node.type = type; Object.assign(node, attributes); return node; }
export function select(options, attributes = {}) {
  const node = el('select'); Object.assign(node, attributes);
  node.append(...options.map(([value, label]) => { const option = el('option', label); option.value = value; return option; }));
  return node;
}
export function submitRow(form, label) {
  const row = el('div', '', 'actions'), submit = el('button', label, 'button primary'); submit.type = 'submit';
  row.append(submit); form.append(row); return submit;
}
export function downloadCsv(filename, text) {
  const url = URL.createObjectURL(new Blob([text], {type: 'text/csv;charset=utf-8;'})), link = el('a');
  link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const safeRender = render => { try { render(); } catch (error) { feedback(error.message, true); } };

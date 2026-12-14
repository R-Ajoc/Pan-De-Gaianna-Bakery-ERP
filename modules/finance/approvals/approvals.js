import { pendingPurchaseOrders, decidePurchaseOrder, purchaseOrderTotal } from '../data/purchasing-link.js';
import { pendingPayrolls, releaseSalary, returnSalary, payDay, weekProblem, salaryAddsUp } from '../data/payroll-link.js';
import { cashBalances } from '../data/cash.js';
import { cashAccountId } from '../data/state.js';
import { find, el, button, table, peso, safeRender, perform, initPage, currentName, dateTime } from '../components/finance-ui.js';

function decisionBar(choices, hint = 'Note (needed to reject or request revision)', extra = null) {
  const bar = el('div', '', 'actions'), label = el('label', hint), note = el('textarea');
  note.rows = 2; note.maxLength = 300; label.append(note); if (extra) bar.append(extra); bar.append(label);
  for (const [text, action, success, style] of choices) bar.append(button(text, () => perform(() => action(currentName(), note.value), success, render), style));
  return bar;
}
// Purchase orders the Purchasing module sent with status "Pending Finance".
function renderPurchaseOrders() {
  const items = pendingPurchaseOrders().map(order => {
    const item = el('article', '', 'queue-item');
    item.append(el('h3', `${order.id} · ${order.vendorName || 'Vendor'}`),
      el('p', `${order.branchName || order.branchId} · ${order.procurementType || 'Purchase order'} · ${order.date}${order.expected ? ` · delivery ${order.expected}` : ''} · ${peso(purchaseOrderTotal(order))}${order.requestedBy ? ` · by ${order.requestedBy}` : ''}`, 'hint'));
    if (order.items?.length) item.append(table([['Item'], ['Qty', 'num'], ['Unit price', 'num'], ['Amount', 'num']],
      order.items.map(line => [line.name, `${line.qty} ${line.unit || ''}`.trim(), peso(line.price), peso(line.qty * line.price)])));
    if (order.notes) item.append(el('p', `Note from Purchasing: ${order.notes}`, 'hint'));
    item.append(decisionBar([
      ['Approve', (by, note) => decidePurchaseOrder(order.id, order.branchId, 'Approved', by, note), `${order.id} approved. Purchasing may now place the order.`, 'primary'],
      ['Reject', (by, note) => decidePurchaseOrder(order.id, order.branchId, 'Rejected', by, note), `${order.id} rejected.`, 'danger'],
    ], 'Note (needed to reject)'));
    return item;
  });
  find('#po-queue').replaceChildren(...(items.length ? items : [el('p', 'No purchase orders are waiting.', 'empty')]));
}

// Detailed view of one pay week: days and salary per employee, and a check that each salary is 6 days x daily rate.
const fromCents = value => peso((Number(value) || 0) / 100);
const payRows = batch => batch.records.map(record => [`${record.employeeName} (${record.employeeId})`, fromCents(record.dailyRateCents),
  String(record.presentDays ?? '—'), String(record.paidLeaveDays ?? 0), String(record.paidDays ?? '—'), fromCents(record.grossCents),
  salaryAddsUp(record) ? 'Adds up' : 'Does not add up']);
const payHeaders = [['Employee'], ['Daily rate', 'num'], ['Days present', 'num'], ['Paid leave', 'num'], ['Days paid', 'num'], ['Salary', 'num'], ['Check']];
function showPayrollDetail(batch) {
  const distributed = batch.records.map(record => record.distributedAt).filter(Boolean).sort().at(-1);
  find('#payroll-detail-title').textContent = `Payroll ${batch.start} to ${batch.end}`;
  find('#payroll-detail-body').replaceChildren(
    el('p', `${batch.branch} · ${batch.records.length} employees · distributed by HR ${dateTime(distributed)}`, 'hint'),
    table([['Summary'], ['Detail']], [['Pay week', `Monday ${batch.start} to Saturday ${batch.end} (6 days)`], ['Salary day', payDay(batch.end)],
      ['Paid in', 'Cash, from Cash on hand'], ['Total salary to release', peso(batch.total)]]),
    el('h3', 'Per employee'),
    table(payHeaders, payRows(batch)),
    ...(weekProblem(batch) ? [el('p', weekProblem(batch), 'hint')] : []));
  find('#payroll-detail').showModal();
}
find('#payroll-detail-close').addEventListener('click', () => find('#payroll-detail').close());

// Payroll HR distributed, one card per week and branch. Each employee's salary is released or returned on its own row.
function renderPayroll() {
  const items = pendingPayrolls().map(batch => {
    const item = el('article', '', 'queue-item'), label = el('label', 'Note (needed to return a salary to HR)'), note = el('textarea');
    note.rows = 2; note.maxLength = 300; label.append(note);
    const act = (action, success) => perform(() => action(currentName(), note.value), success, render);
    const actions = record => {
      const cell = el('div', '', 'row-actions');
      cell.append(button('Release', () => act(by => releaseSalary(record.id, {by, note: note.value}), `Salary released: ${fromCents(record.grossCents)} paid in cash to ${record.employeeName}.`), 'primary small'),
        button('Return', () => act((by, text) => returnSalary(record.id, by, text), `${record.employeeName}'s salary returned to HR.`), 'danger small'));
      return cell;
    };
    item.append(el('h3', `Payroll ${batch.start} to ${batch.end} · ${batch.branch}`),
      el('p', `${batch.records.length} employees waiting · ${peso(batch.total)} · paid in cash on ${payDay(batch.end)}`, 'hint'),
      button('View details', () => showPayrollDetail(batch), 'secondary small'),
      table([['Employee'], ['Days', 'num'], ['Daily rate', 'num'], ['Salary', 'num'], ['Release', 'num']],
        batch.records.map(record => [`${record.employeeName} (${record.employeeId})`, String(record.paidDays ?? ''), fromCents(record.dailyRateCents), fromCents(record.grossCents), actions(record)])),
      el('p', `Paid from Cash on hand (${peso(cashBalances().find(row => row.id === cashAccountId)?.balance || 0)} now).`, 'hint'),
      el('div', '', 'actions'));
    item.lastChild.append(label);
    return item;
  });
  find('#payroll-queue').replaceChildren(...(items.length ? items : [el('p', 'No payroll is waiting. HR sends it with Distribute All Payrolls.', 'empty')]));
}

// Tabs, one list at a time, styled like the Reports tabs. The count shows what is waiting; the choice stays in the URL (#payroll).
const tabs = [
  ['po', 'Purchase orders', () => pendingPurchaseOrders().length],
  ['payroll', 'Payroll', () => pendingPayrolls().reduce((sum, batch) => sum + batch.records.length, 0)],
];
let current = Math.max(0, tabs.findIndex(([id]) => `#${id}` === location.hash));
function selectTab(index, focus = false) {
  current = (index + tabs.length) % tabs.length;
  history.replaceState(null, '', `#${tabs[current][0]}`);
  renderTabs();
  if (focus) find(`#approval-tab-${current}`).focus();
}
function renderTabs() {
  find('#approval-tabs').replaceChildren(...tabs.map(([id, title, count], index) => {
    const tab = el('button', `${title} (${count()})`); tab.type = 'button'; tab.id = `approval-tab-${index}`;
    tab.setAttribute('role', 'tab'); tab.setAttribute('aria-controls', `panel-${id}`);
    tab.setAttribute('aria-selected', String(index === current)); tab.tabIndex = index === current ? 0 : -1;
    tab.addEventListener('click', () => selectTab(index));
    tab.addEventListener('keydown', event => {
      const move = {ArrowRight: 1, ArrowLeft: -1}[event.key];
      if (move) { event.preventDefault(); selectTab(current + move, true); }
      if (event.key === 'Home') { event.preventDefault(); selectTab(0, true); }
      if (event.key === 'End') { event.preventDefault(); selectTab(tabs.length - 1, true); }
    });
    return tab;
  }));
  tabs.forEach(([id], index) => {
    const panel = find(`#panel-${id}`);
    panel.hidden = index !== current;
    panel.setAttribute('aria-labelledby', `approval-tab-${index}`);
  });
}

function render() {
  renderTabs();
  renderPurchaseOrders();
  renderPayroll();
}

initPage('approvals');
window.addEventListener('storage', () => safeRender(render));
safeRender(render);

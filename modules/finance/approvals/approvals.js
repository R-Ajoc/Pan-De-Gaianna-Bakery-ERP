import { listBudgets, reviewBudget, budgetSummary } from '../data/finance-store.js';
import { find, el, button, table, peso, safeRender, perform, initPage, currentName } from '../components/finance-ui.js';

function decisionBar(choices) {
  const bar = el('div', '', 'actions'), label = el('label', 'Note (needed to reject or request revision)'), note = el('textarea');
  note.rows = 2; note.maxLength = 300; label.append(note); bar.append(label);
  for (const [text, action, success, style] of choices) bar.append(button(text, () => perform(() => action(currentName(), note.value), success, render), style));
  return bar;
}
function render() {
  const items = listBudgets().filter(budget => budget.status === 'Pending approval').map(budget => {
    const item = el('article', '', 'queue-item');
    item.append(el('h3', budget.title),
      el('p', `${budget.branch} · ${budget.periodStart} – ${budget.periodEnd} · ${peso(budgetSummary(budget).approved)} · by ${budget.createdBy || '—'}`, 'hint'),
      table([['Category'], ['Description'], ['Amount', 'num']], budget.lines.map(line => [line.category, line.description, peso(line.amount)])),
      decisionBar([
        ['Approve', (by, note) => reviewBudget(budget.reference, 'Approve', by, note), `${budget.reference} approved. Spending may now proceed.`, 'primary'],
        ['Request revision', (by, note) => reviewBudget(budget.reference, 'Request revision', by, note), `Revision requested for ${budget.reference}.`, 'secondary'],
        ['Reject', (by, note) => reviewBudget(budget.reference, 'Reject', by, note), `${budget.reference} rejected.`, 'danger'],
      ]));
    return item;
  });
  find('#budget-queue').replaceChildren(...(items.length ? items : [el('p', 'No budget proposals are waiting.', 'empty')]));
}

initPage('approvals');
window.addEventListener('storage', () => safeRender(render));
safeRender(render);

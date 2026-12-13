import { incomeStatement, cashFlow, monthRange, toCsv } from '../data/reports.js';
import { today } from '../data/state.js';
import { find, el, table, peso, initPage, downloadCsv, safeRender } from '../components/finance-ui.js';

// Reports cover past dates only: from the 1st of this month up to today, never a future date.
const range = {from: monthRange(today()).from, to: today()};
find('#from').value = range.from; find('#to').value = range.to;
function period() {
  const now = today(), from = find('#from'), to = find('#to');
  if (!to.value || to.value > now) to.value = now;
  if (!from.value || from.value > to.value) from.value = `${to.value.slice(0, 7)}-01`; // From can't be after To
  to.max = now; from.max = to.value;
  return {from: from.value, to: to.value};
}

// Shows one report and remembers its rows for the Export CSV button.
let csv = {name: '', rows: []};
function section(headers, rows, name) {
  csv = {name, rows: [headers.map(([label]) => label), ...rows.map(row => row.map(cell => cell?.raw ?? cell))]};
  find('#export').disabled = !rows.length;
  if (!rows.length) return find('#report').replaceChildren(el('p', 'Nothing to show yet.', 'empty'));
  const view = table(headers, rows.map(row => row.map(cell => cell?.text ?? cell)));
  view.querySelectorAll('tbody tr').forEach((tr, index) => { if (/^(Total|Net)/.test(rows[index][0])) tr.classList.add('total'); });
  find('#report').replaceChildren(view);
}
const money = value => ({raw: value, text: peso(value)});

// The reports, one per tab. The third value says whether the From/To dates apply.
const reports = [
  ['Income statement', ({from, to}) => {
    const income = incomeStatement(from, to);
    section([['Item'], ['Amount', 'num']], [
      ...income.income.filter(row => row.amount).map(row => [row.account, money(row.amount)]),
      ['Total income', money(income.totalIncome)],
      ...income.expenses.map(row => [row.account, money(row.amount)]),
      ['Total expenses', money(income.totalExpenses)],
      ['Net income', money(income.netIncome)]], `income-statement-${from}-${to}`);
  }, true],
  ['Cash flow', ({from, to}) => {
    const flow = cashFlow(from, to);
    section([['Account'], ['Opening', 'num'], ['In', 'num'], ['Out', 'num'], ['Closing', 'num']],
      [...flow.accounts.map(row => [row.account, money(row.opening), money(row.inflows), money(row.outflows), money(row.closing)]),
        ['Total', money(flow.opening), money(flow.inflows), money(flow.outflows), money(flow.closing)]], `cash-flow-${from}-${to}`);
  }, true],
];

// Tabs: one report at a time, styled like the Operations Production Results tabs.
let current = 0;
function selectTab(index, focus = false) {
  current = (index + reports.length) % reports.length;
  safeRender(render);
  if (focus) find(`#report-tab-${current}`).focus();
}

function renderTabs() {
  find('#report-tabs').replaceChildren(...reports.map(([title], index) => {
    const tab = el('button', title); tab.type = 'button'; tab.id = `report-tab-${index}`;
    tab.setAttribute('role', 'tab'); tab.setAttribute('aria-controls', 'report-panel');
    tab.setAttribute('aria-selected', String(index === current)); tab.tabIndex = index === current ? 0 : -1;
    tab.addEventListener('click', () => selectTab(index));
    // Arrow keys move between tabs, as in standard tab bars.
    tab.addEventListener('keydown', event => {
      const move = {ArrowRight: 1, ArrowLeft: -1}[event.key];
      if (move) { event.preventDefault(); selectTab(current + move, true); }
      if (event.key === 'Home') { event.preventDefault(); selectTab(0, true); }
      if (event.key === 'End') { event.preventDefault(); selectTab(reports.length - 1, true); }
    });
    return tab;
  }));
  find('#report-panel').setAttribute('aria-labelledby', `report-tab-${current}`);
}

function render() {
  const [, show, dated] = reports[current];
  for (const id of ['#from', '#to']) find(id).parentElement.hidden = !dated;
  renderTabs(); show(period());
}

initPage('reports');
find('#export').addEventListener('click', () => downloadCsv(`${csv.name}.csv`, toCsv(csv.rows)));
for (const id of ['#from', '#to']) find(id).addEventListener('change', () => safeRender(render));
window.addEventListener('storage', () => safeRender(render));
safeRender(render);

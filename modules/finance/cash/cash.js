import { cashBalances, addAccount, movements, setCleared, clearedBalance, reconcileAccount, listReconciliations, listAccounts } from '../data/cash.js';
import { today } from '../data/state.js';
import { find, el, table, peso, dateTime, perform, initPage, currentName, field, input, select, submitRow, safeRender } from '../components/finance-ui.js';

function buildAccountForm() {
  const form = el('form', '', 'grid'); form.noValidate = true;
  const name = field(form, 'Account name', input('text', {maxLength: 80, placeholder: 'e.g. BDO Savings'}));
  const type = field(form, 'Type', select([['Bank', 'Bank'], ['Cash', 'Cash']]));
  const bankName = field(form, 'Bank name', input('text', {maxLength: 80}));
  const accountNo = field(form, 'Account no. (optional)', input('text', {maxLength: 40}));
  const opening = field(form, 'Opening balance (₱)', input('number', {min: '0', step: '0.01', value: '0'}));
  type.addEventListener('change', () => { bankName.parentElement.hidden = accountNo.parentElement.hidden = type.value !== 'Bank'; });
  submitRow(form, 'Add account');
  form.addEventListener('submit', event => {
    event.preventDefault();
    perform(() => { addAccount({name: name.value, type: type.value, bankName: bankName.value, accountNo: accountNo.value, openingBalance: opening.value, by: currentName()}); form.reset(); opening.value = '0'; },
      'Account added.', render);
  });
  find('#account-form').replaceChildren(form);
}
buildAccountForm();

function renderAccounts() {
  const balances = cashBalances();
  find('#accounts').replaceChildren(table([['Account'], ['Type'], ['Opening', 'num'], ['Balance', 'num']],
    [...balances.map(item => [item.name, item.type, peso(item.openingBalance), peso(item.balance)]),
      ['Total', '', '', peso(balances.reduce((sum, item) => sum + item.balance, 0))]]));
  const filter = find('#account-filter'), current = filter.value;
  filter.replaceChildren(...listAccounts().map(item => { const option = el('option', item.name); option.value = item.id; return option; }));
  if ([...filter.options].some(option => option.value === current)) filter.value = current;
}

function renderMovements() {
  const accountId = find('#account-filter').value, items = movements().filter(item => item.accountId === accountId);
  // Only bank accounts have statements to reconcile against.
  const isBank = listAccounts().find(item => item.id === accountId)?.type === 'Bank';
  find('#reconcile-section').hidden = !isBank;
  const rows = items.map(item => {
    const box = input('checkbox', {checked: item.cleared, disabled: !!item.voided});
    box.setAttribute('aria-label', `Cleared ${item.receipt}`);
    box.addEventListener('change', () => perform(() => setCleared(item.reference, box.checked, currentName()), box.checked ? `${item.receipt} marked cleared.` : `${item.receipt} unmarked.`, render));
    const cells = [item.date, item.description, item.receipt, item.direction === 'In' ? peso(item.amount) : '', item.direction === 'Out' ? peso(item.amount) : '', item.voided ? 'Void' : ''];
    return isBank ? [box, ...cells] : cells;
  });
  const headers = [['Date'], ['Description'], ['OR no.'], ['In', 'num'], ['Out', 'num'], ['']];
  const list = table(isBank ? [['Cleared'], ...headers] : headers, rows);
  items.forEach((item, index) => { if (item.voided) list.querySelectorAll('tbody tr')[index].classList.add('voided'); });
  find('#movements').replaceChildren(items.length ? list : el('p', 'No transactions in this account yet.', 'empty'));

  const form = el('form', '', 'grid'); form.noValidate = true;
  const date = field(form, 'Statement date', input('date', {max: today(), value: today()}));
  const balance = field(form, 'Statement ending balance (₱)', input('number', {step: '0.01'}));
  const status = el('p', '', 'hint');
  const update = () => { try { const cleared = clearedBalance(accountId, date.value || today()); const diff = Number(balance.value) - cleared;
    status.textContent = `Cleared balance as of ${date.value}: ${peso(cleared)}${balance.value === '' ? '' : ` · difference ${peso(diff)}`}`; } catch { status.textContent = ''; } };
  date.addEventListener('input', update); balance.addEventListener('input', update);
  submitRow(form, 'Save reconciliation');
  form.addEventListener('submit', event => {
    event.preventDefault();
    perform(() => reconcileAccount(accountId, {statementDate: date.value, statementBalance: balance.value, by: currentName()}), 'Reconciliation saved.', render);
  });
  update();
  find('#reconcile').replaceChildren(status, form);
}

function renderHistory() {
  const names = Object.fromEntries(listAccounts().map(item => [item.id, item.name])), list = listReconciliations();
  find('#history-panel').hidden = !list.length;
  find('#history').replaceChildren(table([['Account'], ['Statement date'], ['Balance', 'num'], ['By'], ['Saved']],
    list.map(item => [names[item.accountId], item.statementDate, peso(item.statementBalance), item.by, dateTime(item.at)])));
}

function render() { renderAccounts(); renderMovements(); renderHistory(); }
initPage('cash');
find('#account-filter').addEventListener('change', () => safeRender(renderMovements));
window.addEventListener('storage', () => safeRender(render));
safeRender(render);

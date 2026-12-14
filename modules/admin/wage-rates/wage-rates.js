// Admin → Human Resources → Daily Wage Rates (System Admin only: this page's guard, and the server
// checks the signed-in session on every request). One default daily rate per role or position, in
// pesos on screen and integer centavos in the database. HR's employee form fills Daily Rate from these.
import { initializeAdminLayout } from '../components/admin-layout.js';
import { icon } from '../components/icons.js';
import { bindDialogDismiss, emptyTableRow, escapeHtml, formatDateTime, openDialog, showToast } from '../components/admin-ui.js';
import { getWageRates, previewWageRate, saveWageRate } from '../data/admin-repository.js';

const user = initializeAdminLayout('hr-wage-rates', 'Human Resources / Daily Wage Rates');
const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });
const formatRate = centavos => centavos == null ? '—' : peso.format(centavos / 100);
const scopeText = { 'new-only': 'New employees only', existing: 'Also existing employees' };

// Same rule as the server: pesos with up to two decimals, greater than zero.
export function rateInputError(value) {
  const text = String(value ?? '').trim().replace(/,/g, '');
  if (!text) return 'Enter the daily rate.';
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return 'Use numbers with up to two decimal places, e.g. 650 or 650.50.';
  if (!(Number(text) > 0)) return 'The daily rate must be greater than zero.';
  if (Number(text) > 9999999.99) return 'The daily rate must be at most ₱9,999,999.99.';
  return '';
}

if (user) {
  let rates = [];
  let change = null; // { mode, position, rate, preview }

  document.querySelector('#main-content').innerHTML = `
    <div class="page-heading"><div><h1>Daily Wage Rates</h1><p class="page-description">Default daily rate for each role or position. HR’s employee form fills Daily Rate from these; each employee keeps the rate saved on their record, which payroll uses.</p></div><div class="page-actions"><button id="add-rate" class="button button-primary" type="button">${icon('plus')} Add rate</button></div></div>
    <section class="surface" aria-labelledby="rates-heading">
      <div class="surface-heading"><h2 id="rates-heading">Roles and positions</h2></div>
      <div class="table-wrap"><table class="data-table wage-table"><thead><tr><th>Role / position</th><th>Default daily rate</th><th>Employees</th><th>Last changed</th><th>Actions</th></tr></thead><tbody id="rate-rows"></tbody></table></div>
      <div class="table-footer"><span id="rate-count" role="status" aria-live="polite"></span></div>
    </section>
    <section class="surface wage-history" aria-labelledby="history-heading">
      <div class="surface-heading"><h2 id="history-heading">Recent changes</h2></div>
      <div class="table-wrap"><table class="data-table wage-table"><thead><tr><th>Date</th><th>Role / position</th><th>Old → new rate</th><th>Applied to</th><th>Employees updated</th><th>Changed by</th></tr></thead><tbody id="history-rows"></tbody></table></div>
    </section>
    <dialog id="rate-dialog" aria-labelledby="rate-dialog-title"><form id="rate-form" novalidate>
      <div class="dialog-header"><div><h2 id="rate-dialog-title">Add rate</h2><p id="rate-dialog-description">Set the default daily rate for a role or position.</p></div><button class="dialog-close" type="button" aria-label="Close" data-dialog-close>${icon('close')}</button></div>
      <div class="dialog-body">
        <div id="rate-step-edit" class="field-grid">
          <label class="field field-span">Role or position<input id="rate-position" name="position" required maxlength="60" autocomplete="off" list="rate-position-suggestions" aria-describedby="rate-position-error"></label>
          <datalist id="rate-position-suggestions"></datalist>
          <span id="rate-position-error" class="field-error field-span" hidden></span>
          <label class="field field-span">Default daily rate (₱ per day)<input id="rate-amount" name="rate" required inputmode="decimal" autocomplete="off" placeholder="e.g. 650.00" aria-describedby="rate-amount-help rate-amount-error"></label>
          <span id="rate-amount-help" class="field-help field-span">Greater than zero, up to two decimal places.</span>
          <span id="rate-amount-error" class="field-error field-span" hidden></span>
        </div>
        <div id="rate-step-confirm" hidden>
          <dl class="rate-summary">
            <div><dt>Role / position</dt><dd id="confirm-position"></dd></div>
            <div><dt>Current rate</dt><dd id="confirm-old"></dd></div>
            <div><dt>New rate</dt><dd id="confirm-new"></dd></div>
            <div><dt>Employees with this position</dt><dd id="confirm-count"></dd></div>
          </dl>
          <fieldset class="rate-scope"><legend>Apply the new rate to</legend>
            <label class="rate-scope-option"><input type="radio" name="scope" value="new-only" checked><span><strong>New employees only</strong><small>Existing employees keep the rate saved on their record.</small></span></label>
            <label class="rate-scope-option"><input type="radio" name="scope" value="existing" id="scope-existing"><span><strong id="scope-existing-title">Also update existing employees</strong><small id="scope-existing-detail"></small></span></label>
          </fieldset>
        </div>
        <p id="rate-dialog-error" class="field-error" role="alert" hidden></p>
      </div>
      <div class="dialog-actions">
        <button id="rate-back" class="button" type="button" hidden>Back</button>
        <button class="button" type="button" data-dialog-close>Cancel</button>
        <button id="rate-submit" class="button button-primary" type="submit">Review change</button>
      </div>
    </form></dialog>`;

  const rateRows = document.querySelector('#rate-rows');
  const historyRows = document.querySelector('#history-rows');
  const dialog = document.querySelector('#rate-dialog');
  const form = document.querySelector('#rate-form');
  const positionInput = document.querySelector('#rate-position');
  const amountInput = document.querySelector('#rate-amount');
  const editStep = document.querySelector('#rate-step-edit');
  const confirmStep = document.querySelector('#rate-step-confirm');
  const submitButton = document.querySelector('#rate-submit');
  const backButton = document.querySelector('#rate-back');
  const dialogError = document.querySelector('#rate-dialog-error');
  bindDialogDismiss(dialog);

  const showFieldError = (input, errorId, message) => {
    const error = document.querySelector(`#${errorId}`);
    error.textContent = message;
    error.hidden = !message;
    input.setAttribute('aria-invalid', String(Boolean(message)));
  };
  const showDialogError = message => { dialogError.textContent = message; dialogError.hidden = !message; };

  function renderRates() {
    rateRows.innerHTML = rates.length ? rates.map(rate => `<tr>
      <td class="primary-cell"><strong>${escapeHtml(rate.position)}</strong></td>
      <td>${rate.rateCentavos == null ? '<span class="status-badge status-warning">No default yet</span>' : `<strong>${formatRate(rate.rateCentavos)}</strong>`}</td>
      <td>${rate.employees}</td>
      <td>${rate.updatedAt ? `${formatDateTime(rate.updatedAt)}<small class="cell-note">${escapeHtml(rate.updatedBy)}</small>` : '—'}</td>
      <td><button class="button button-small" type="button" data-position="${escapeHtml(rate.position)}" aria-label="${rate.rateCentavos == null ? 'Set' : 'Edit'} the daily rate for ${escapeHtml(rate.position)}">${rate.rateCentavos == null ? 'Set rate' : `${icon('edit')} Edit`}</button></td>
    </tr>`).join('') : emptyTableRow(5, 'No roles or positions yet. Add a rate, or add employees in HR.');
    const withRate = rates.filter(rate => rate.rateCentavos != null).length;
    document.querySelector('#rate-count').textContent = `${withRate} of ${rates.length} roles and positions have a default rate`;
    document.querySelector('#rate-position-suggestions').innerHTML = rates.filter(rate => rate.rateCentavos == null)
      .map(rate => `<option value="${escapeHtml(rate.position)}"></option>`).join('');
  }

  function renderHistory(changes) {
    historyRows.innerHTML = changes.length ? changes.map(item => `<tr>
      <td>${formatDateTime(item.at)}</td>
      <td>${escapeHtml(item.position)}</td>
      <td>${item.oldCentavos == null ? 'New' : formatRate(item.oldCentavos)} → <strong>${formatRate(item.newCentavos)}</strong></td>
      <td>${scopeText[item.scope] || escapeHtml(item.scope)}</td>
      <td>${item.employeesUpdated}</td>
      <td>${escapeHtml(item.changedByName)}<small class="cell-note">${escapeHtml(item.changedByUsername)}</small></td>
    </tr>`).join('') : emptyTableRow(6, 'No rate changes yet.');
  }

  async function load() {
    rateRows.innerHTML = emptyTableRow(5, 'Loading daily wage rates…');
    historyRows.innerHTML = emptyTableRow(6, 'Loading…');
    const result = await getWageRates();
    if (!result.ok) {
      rateRows.innerHTML = `<tr class="empty-row"><td colspan="5">${escapeHtml(result.message || 'Daily wage rates could not be loaded.')} <button id="rates-retry" class="button button-small" type="button">Try again</button></td></tr>`;
      historyRows.innerHTML = emptyTableRow(6, '—');
      document.querySelector('#rates-retry').addEventListener('click', load);
      return;
    }
    rates = result.rates;
    renderRates();
    renderHistory(result.changes);
  }

  function showStep(step) {
    editStep.hidden = step !== 'edit';
    confirmStep.hidden = step !== 'confirm';
    backButton.hidden = step !== 'confirm';
    submitButton.textContent = step === 'confirm' ? 'Confirm and save' : 'Review change';
    showDialogError('');
  }

  function openRateDialog(rate = null) {
    const editing = rate?.rateCentavos != null;
    change = { mode: editing ? 'edit' : 'add' };
    form.reset();
    showStep('edit');
    showFieldError(positionInput, 'rate-position-error', '');
    showFieldError(amountInput, 'rate-amount-error', '');
    document.querySelector('#rate-dialog-title').textContent = editing ? `Edit ${rate.position} rate` : rate ? `Set ${rate.position} rate` : 'Add rate';
    document.querySelector('#rate-dialog-description').textContent = editing
      ? `Current default: ${formatRate(rate.rateCentavos)} a day.` : 'Set the default daily rate for a role or position.';
    positionInput.value = rate?.position || '';
    positionInput.readOnly = Boolean(rate);
    amountInput.value = editing ? (rate.rateCentavos / 100).toFixed(2) : '';
    openDialog(dialog, rate ? '#rate-amount' : '#rate-position');
  }

  async function review() {
    const position = positionInput.value.trim().replace(/\s+/g, ' ');
    const positionError = !position ? 'Enter a role or position.'
      : change.mode === 'add' && rates.some(rate => rate.rateCentavos != null && rate.position.toLowerCase() === position.toLowerCase())
        ? `${position} already has a default rate. Use Edit on its row instead.` : '';
    const amountError = rateInputError(amountInput.value);
    showFieldError(positionInput, 'rate-position-error', positionError);
    showFieldError(amountInput, 'rate-amount-error', amountError);
    if (positionError || amountError) return (positionError ? positionInput : amountInput).focus();

    submitButton.disabled = true;
    const preview = await previewWageRate({ position, rate: amountInput.value.trim() });
    submitButton.disabled = false;
    if (!preview.ok) return showDialogError(preview.message);
    if (preview.oldCentavos === preview.newCentavos) return showFieldError(amountInput, 'rate-amount-error', `${preview.position} is already ${formatRate(preview.newCentavos)} a day.`);
    change = { ...change, position: preview.position, rate: amountInput.value.trim(), preview };

    document.querySelector('#confirm-position').textContent = preview.position;
    document.querySelector('#confirm-old').textContent = preview.oldCentavos == null ? 'None yet (new default)' : `${formatRate(preview.oldCentavos)} a day`;
    document.querySelector('#confirm-new').textContent = `${formatRate(preview.newCentavos)} a day`;
    document.querySelector('#confirm-count').textContent = String(preview.affectedEmployees);
    const existing = document.querySelector('#scope-existing');
    existing.disabled = preview.affectedEmployees === 0;
    document.querySelector('#scope-existing-title').textContent = preview.affectedEmployees
      ? `Also update ${preview.affectedEmployees} existing employee${preview.affectedEmployees === 1 ? '' : 's'}` : 'Also update existing employees';
    document.querySelector('#scope-existing-detail').textContent = preview.affectedEmployees
      ? `Their saved daily rate changes to ${formatRate(preview.newCentavos)}; payroll uses it from now on.` : `No employee has the ${preview.position} position yet.`;
    form.elements.scope.value = 'new-only';
    showStep('confirm');
    form.querySelector('input[name="scope"]:checked').focus();
  }

  async function confirm() {
    const scope = form.elements.scope.value;
    submitButton.disabled = true;
    const result = await saveWageRate({ mode: change.mode, position: change.position, rate: change.rate, scope, expectedOldCentavos: change.preview.oldCentavos });
    submitButton.disabled = false;
    if (!result.ok) return showDialogError(result.message);
    dialog.close();
    showToast(`${result.position} is now ${formatRate(result.newCentavos)} a day${scope === 'existing' ? `; ${result.employeesUpdated} employee${result.employeesUpdated === 1 ? '' : 's'} updated` : ' for new employees'}.`);
    await load();
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (confirmStep.hidden) review(); else confirm();
  });
  backButton.addEventListener('click', () => { showStep('edit'); amountInput.focus(); });
  amountInput.addEventListener('input', () => showFieldError(amountInput, 'rate-amount-error', ''));
  positionInput.addEventListener('input', () => showFieldError(positionInput, 'rate-position-error', ''));
  document.querySelector('#add-rate').addEventListener('click', () => openRateDialog());
  rateRows.addEventListener('click', event => {
    const button = event.target.closest('[data-position]');
    if (button) openRateDialog(rates.find(rate => rate.position === button.dataset.position));
  });
  load();
}

import { initializeAdminLayout } from '../components/admin-layout.js';
import { icon } from '../components/icons.js';
import { getConfiguration } from '../data/admin-repository.js';
import { showToast } from '../components/admin-ui.js';

initializeAdminLayout('configuration', 'Configuration');
let savedConfiguration = getConfiguration();

document.querySelector('#main-content').innerHTML = `
  <div class="page-heading"><div><h1>Configuration</h1><p class="page-description">Manage shared business and regional settings.</p><span class="sample-note">Static sample settings · affects receipts, reports, and printed records</span></div></div>
  <form id="configuration-form" class="section-stack">
    <section class="surface settings-section" aria-labelledby="business-title"><div class="section-heading"><h2 id="business-title">Business information</h2><p>Details shown on customer-facing and printed records.</p></div><div class="field-grid"><label class="field">Business name<input name="businessName" required></label><label class="field">Contact number<input name="contactNumber" type="tel" required></label><label class="field field-span">Business address<textarea name="businessAddress" required></textarea></label><label class="field field-span">Receipt footer<textarea name="receiptFooter" required></textarea></label></div></section>
    <section class="surface settings-section" aria-labelledby="regional-title"><div class="section-heading"><h2 id="regional-title">Regional settings</h2><p>Formats used throughout the Administration workspace.</p></div><div class="field-grid"><label class="field">Currency<select name="currency"><option value="PHP">Philippine Peso (PHP)</option><option value="USD">US Dollar (USD)</option></select></label><label class="field">Timezone<select name="timezone"><option value="Asia/Manila">Asia/Manila (UTC+8)</option><option value="UTC">UTC</option></select></label><label class="field">Date format<select name="dateFormat"><option value="MM/DD/YYYY">MM/DD/YYYY</option><option value="DD/MM/YYYY">DD/MM/YYYY</option><option value="YYYY-MM-DD">YYYY-MM-DD</option></select></label><label class="field">Default language<select name="language"><option value="English">English</option><option value="Filipino">Filipino</option></select></label></div></section>
    <section class="surface settings-section" aria-labelledby="defaults-title"><div class="section-heading"><h2 id="defaults-title">Shared defaults</h2><p>Starting values used by inventory and payment workflows.</p></div><div class="field-grid"><label class="field">Default low-stock warning<input name="lowStockWarning" type="number" min="1" step="1" required></label><label class="field">Default unit<select name="defaultUnit"><option value="piece">Piece</option><option value="kilogram">Kilogram</option><option value="gram">Gram</option><option value="liter">Liter</option><option value="pack">Pack</option></select></label><label class="toggle-row field-span"><span class="toggle-copy"><strong>Allow GCash payments</strong><small>Show GCash as an available Sales payment method.</small></span><span class="switch"><input name="allowGcash" type="checkbox" aria-label="Allow GCash payments"><span class="switch-track" aria-hidden="true"></span></span></label></div></section>
    <div class="form-actions"><button id="cancel-configuration" class="button" type="button">Cancel</button><button class="button button-primary" type="submit">${icon('save')} Save configuration</button></div>
  </form>`;

const form = document.querySelector('#configuration-form');
function fillForm(configuration) {
  Object.entries(configuration).forEach(([key, value]) => {
    const field = form.elements.namedItem(key);
    if (!field) return;
    if (field.type === 'checkbox') field.checked = value;
    else field.value = value;
  });
}
function readForm() {
  const data = Object.fromEntries(new FormData(form));
  return { ...data, lowStockWarning: Number(data.lowStockWarning), allowGcash: form.elements.allowGcash.checked };
}
form.addEventListener('submit', event => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  savedConfiguration = readForm();
  showToast('Configuration saved for this session.');
});
document.querySelector('#cancel-configuration').addEventListener('click', () => { fillForm(savedConfiguration); showToast('Unsaved configuration changes were discarded.'); });
fillForm(savedConfiguration);

// Bakery sample records, loaded by the sidebar's "Load sample data" button.
// Built through the real Finance functions, so every record passes the same rules as a typed entry.
// Names match the Admin module's sample employees: Ben Ramos (Finance Staff), Mia Santos (Manager).
import { financeStorageKey, cashAccountId } from './state.js';
import { saveBudgetDraft, submitBudget, reviewBudget, recordTransaction, voidTransaction } from './finance-store.js';
import { hrKey } from './payroll-link.js';
import { salesKey } from './sales-link.js';

const officer = 'Ben Ramos', approver = 'Mia Santos';

// HR payroll for the week Monday Nov 30 to Saturday Dec 5, 2026, saved the way HR's payroll page saves it after
// "Distribute All Payrolls" (centavos). Bakery rules: ₱300 a day for a fixed 6 days, paid in cash on Saturday.
const payStart = '2026-11-30', payEnd = '2026-12-05', dailyRateCents = 30000;
function hrPayrollRecord(employeeId, employeeName, branch, days) {
  const grossCents = dailyRateCents * days;
  return {id: JSON.stringify([employeeId, payStart, payEnd]), employeeId, employeeName, branch, start: payStart, end: payEnd,
    dailyRateCents, presentDays: days, paidLeaveDays: 0, paidDays: days, basePayCents: grossCents, paidLeaveCents: 0, grossCents,
    status: 'distributed',
    updatedAt: '2026-12-05T09:00:00.000Z', distributedAt: '2026-12-05T09:00:00.000Z'};
}
const samplePayroll = () => [
  hrPayrollRecord('EMP-001', 'Maria Santos', 'Pres. Magsaysay (Main Branch)', 6),
  hrPayrollRecord('EMP-002', 'Carlo Reyes', 'Pres. Magsaysay (Main Branch)', 6),
  hrPayrollRecord('EMP-003', 'Ana Dela Cruz', 'Pres. Magsaysay (Main Branch)', 6),
  hrPayrollRecord('EMP-004', 'Jose Villanueva', 'Pres. Magsaysay (Main Branch)', 6),
  hrPayrollRecord('EMP-005', 'Liza Bautista', 'Pres. Magsaysay (Main Branch)', 6),
  hrPayrollRecord('EMP-006', 'Ramon Garcia', 'Pres. Magsaysay (Main Branch)', 6),
  hrPayrollRecord('EMP-007', 'Grace Mendoza', 'Pres. Magsaysay (Main Branch)', 6),
];
// Puts the sample payroll in HR's saved records (fresh, not yet released), or takes it out; other HR records stay.
function setSamplePayroll(include) {
  let data;
  try { data = JSON.parse(localStorage.getItem(hrKey)); } catch { data = null; }
  const records = Array.isArray(data?.records) ? data.records : [], sample = samplePayroll(), ids = new Set(sample.map(record => record.id));
  // Also the earlier sample (Nov 16-30, ₱650/₱550 a day), recognised by its fixed distribution time so HR's own records stay.
  const oldSample = record => record.start === '2026-11-16' && record.end === '2026-11-30' && record.distributedAt === '2026-12-01T09:00:00.000Z';
  localStorage.setItem(hrKey, JSON.stringify({...data, records: [...records.filter(record => !ids.has(record.id) && !oldSample(record)), ...(include ? sample : [])]}));
}

// Purchase orders waiting for Finance, in Purchasing's saved orders (gis_purchasing_<branch>), shaped like the orders
// Purchasing's "Send to Finance" saves. PO-2026-002 is Purchasing's own demo order (copied from sample-purchasing.js);
// the others are Finance's samples, marked financeSample. Load puts them back as Pending Finance; Remove takes them out.
// Purchasing re-creates its samples only when its saved data is missing, and numbers new orders after the highest
// existing one; a sample whose number Purchasing already used is renumbered, so numbers never clash. Other orders and requisitions stay.
const samplePoBranch = 'branch-pan-de-gaianna-main', samplePoKey = `gis_purchasing_${samplePoBranch}`;
const samplePo = (id, requisitionId, vendorType, vendorCategory, vendorName, date, items, notes, financeSample = true) => ({id, branchId: samplePoBranch,
  branchName: 'Pan De Gianna Bakery', requisitionId, procurementType: 'Spot Purchasing', vendorType, vendorCategory, vendorName, date, expected: '',
  status: 'Pending Finance', financeStatus: 'Pending', financeSubmittedAt: `${date}T01:00:00.000Z`, items, notes, ...(financeSample ? {financeSample} : {})});
const samplePurchaseOrders = () => [
  samplePo('PO-2026-002', 'REQ-2026-002', 'Local Store', 'Public Market', 'Carbon Public Market Stall 14', '2026-12-05',
    [{name: 'Cooking oil', qty: 10, unit: 'liters', price: 145}], 'Demo order awaiting Finance decision.', false),
  samplePo('PO-2026-003', 'REQ-2026-003', 'Maxim Order', '', 'Cebu Baking Supplies', '2026-12-07',
    [{name: 'Bread flour', qty: 10, unit: 'sacks', price: 1250}, {name: 'Margarine', qty: 5, unit: 'kg', price: 180}], 'Flour is below the reorder level; margarine for the week.'),
  samplePo('PO-2026-004', 'REQ-2026-004', 'Local Store', 'Nearby Store', 'Aling Nena Store', '2026-12-08',
    [{name: 'Eggs', qty: 2, unit: 'trays', price: 240}, {name: 'Evaporated milk', qty: 12, unit: 'cans', price: 38}], 'Eggs and milk for ensaymada and pan de leche.'),
  samplePo('PO-2026-005', 'REQ-2026-005', 'Local Store', 'Public Market', 'Carbon Public Market Stall 22', '2026-12-08',
    [{name: 'White sugar', qty: 10, unit: 'kg', price: 68}, {name: 'Brown sugar', qty: 5, unit: 'kg', price: 72}], 'Sugar for the weekend batch.'),
  samplePo('PO-2026-006', 'REQ-2026-006', 'Maxim Order', '', 'Cebu Baking Supplies', '2026-12-09',
    [{name: 'Instant yeast', qty: 2, unit: 'kg', price: 380}, {name: 'Baking powder', qty: 1, unit: 'kg', price: 210}], 'Yeast and baking powder running low.'),
];
function setSamplePurchaseOrder(include) {
  let data;
  try { data = JSON.parse(localStorage.getItem(samplePoKey)); } catch { return; } // unreadable: leave Purchasing's data alone
  if (!include && !data) return;
  const orders = Array.isArray(data?.orders) ? data.orders : [], requisitions = Array.isArray(data?.requisitions) ? data.requisitions : [];
  const sample = samplePurchaseOrders(), ours = order => order.financeSample || order.id === 'PO-2026-002';
  const kept = orders.filter(order => !ours(order)), taken = new Set(kept.map(order => order.id));
  // Never replace an order Purchasing made itself: a sample whose number is taken gets the next free number instead.
  let next = Math.max(6, ...kept.map(order => Number(String(order.id).split('-').pop()) || 0));
  const added = include ? sample.filter(order => order.id !== 'PO-2026-002' || !taken.has(order.id))
    .map(order => taken.has(order.id) ? {...order, id: `PO-2026-${String(++next).padStart(3, '0')}`} : order) : [];
  localStorage.setItem(samplePoKey, JSON.stringify({...data, orders: [...kept, ...added], requisitions}));
}

// Sales module cash sales (walk-in POS sales), saved the way Sales' POS saves a completed sale: a transaction,
// its cash payment and one stock movement per item. Product IDs, names and prices are from Sales' catalog
// (sales-seed.js). Sample records carry ids with FINSAMPLE so Remove takes out only these; Sales' own sales stay.
const salesCashier = {id: 'CASHIER-DEMO-001', displayName: 'Mia Santos (Demo)'};
const sampleSales = [
  ['2026-12-05', [['PRD-003', 'Ensaymada', 'per piece', 1200, 40], ['PRD-068', 'Cinamon', 'per piece', 1800, 30], ['PRD-067', 'Torta', 'per piece', 1500, 20]]],
  ['2026-12-05', [['PRD-065', 'Star bread', 'per piece', 1200, 40], ['PRD-058', 'Donut', 'per piece', 700, 50], ['PRD-072', 'Softdrinks', 'per bottle', 2000, 12]]],
  ['2026-12-07', [['PRD-069', 'Pan de leche', 'per piece / pack', 2800, 20], ['PRD-070', 'Sliced bread', 'per loaf', 6000, 8], ['PRD-071', 'Banana cake', 'whole cake', 12000, 2]]],
  ['2026-12-07', [['PRD-016', 'Choco german', 'per pack', 1200, 40], ['PRD-057', 'Crinkles', 'per piece', 700, 50], ['PRD-059', 'Polvoron', 'per piece', 700, 40]]],
  ['2026-12-08', [['PRD-003', 'Ensaymada', 'per piece', 1200, 40], ['PRD-068', 'Cinamon', 'per piece', 1800, 40], ['PRD-066', 'Banana cake', 'per slice', 1500, 30]]],
  ['2026-12-08', [['PRD-064', 'Raisin bread', 'per piece', 1200, 30], ['PRD-063', 'Papaya', 'per piece', 1200, 30], ['PRD-073', 'Water bottle', 'per bottle', 2500, 12]]],
];
function sampleSalesRecords() {
  const transactions = [], payments = [], stockMovements = [];
  sampleSales.forEach(([date, lines], index) => {
    const n = String(index + 1).padStart(3, '0'), compact = date.replaceAll('-', ''), at = `${date}T02:${n.slice(1)}:00.000Z`; // 10:xx am Manila
    const reference = `SAL-${compact}-FINSAMPLE${n}`, paymentReference = `PAY-${compact}-FINSAMPLE${n}`;
    const items = lines.map(([productId, productName, unit, unitPriceCentavos, quantity]) =>
      ({productId, productName, unit, recipeReference: productId === 'PRD-003' ? 'RCP-003' : null, unitPriceCentavos, quantity, lineSubtotalCentavos: unitPriceCentavos * quantity}));
    const total = items.reduce((sum, item) => sum + item.lineSubtotalCentavos, 0);
    transactions.push({id: `txn_FINSAMPLE${n}`, reference, checkoutId: `CHK-FINSAMPLE${n}`,
      requestFingerprint: JSON.stringify({items: items.map(({productId, quantity, unitPriceCentavos}) => ({productId, quantity, unitPriceCentavos})), cashReceivedCentavos: total}),
      type: 'walk-in-sale', status: 'completed', createdAt: at, businessDate: date, cashier: salesCashier, items,
      itemCount: items.reduce((sum, item) => sum + item.quantity, 0), subtotalCentavos: total, totalCentavos: total,
      paymentReference, receiptReference: `RCP-${compact}-FINSAMPLE${n}`});
    payments.push({id: `pay_FINSAMPLE${n}`, reference: paymentReference, transactionReference: reference, method: 'cash', status: 'paid',
      amountAppliedCentavos: total, cashTenderedCentavos: total, changeCentavos: 0, paidAt: at, cashier: salesCashier});
    items.forEach((item, line) => stockMovements.push({id: `mov_FINSAMPLE${n}_${line + 1}`, productId: item.productId, quantity: item.quantity,
      direction: 'out', movementType: 'walk-in-sale', transactionReference: reference, occurredAt: at, cashier: salesCashier}));
  });
  return {transactions, payments, stockMovements};
}
// Adds the sample sales to Sales' saved data, or takes them out; Sales' other records stay.
function setSampleSales(include) {
  let data;
  try { data = JSON.parse(localStorage.getItem(salesKey)); } catch { return; } // unreadable: leave Sales' data alone
  if (!data && !include) return;
  data ||= {version: 1, transactions: [], preOrders: [], payments: [], stockMovements: []};
  const sample = sampleSalesRecords(), mine = record => String(record.id).includes('FINSAMPLE');
  for (const key of ['transactions', 'payments', 'stockMovements'])
    data[key] = [...(Array.isArray(data[key]) ? data[key] : []).filter(record => !mine(record)), ...(include ? sample[key] : [])];
  localStorage.setItem(salesKey, JSON.stringify(data));
}

// Empties Finance in this browser: back to the starting state (one Cash on hand account at ₱10,000).
export function removeSampleData() {
  if (!globalThis.localStorage) throw new Error('Browser storage is unavailable.');
  localStorage.removeItem(financeStorageKey);
  setSamplePayroll(false);
  setSamplePurchaseOrder(false);
  setSampleSales(false);
}

// Replaces every Finance record in this browser with the sample records.
export function loadSampleData() {
  if (!globalThis.localStorage) throw new Error('Browser storage is unavailable.');
  localStorage.removeItem(financeStorageKey);
  setSamplePayroll(true);
  setSamplePurchaseOrder(true);
  setSampleSales(true);
  // BUD-001: approved, with spending recorded against it.
  const supplies = saveBudgetDraft({title: 'December ingredients and supplies', branch: 'Main', periodStart: '2026-12-01', periodEnd: '2026-12-31', by: officer, lines: [
    {category: 'Ingredients', description: 'Flour, sugar, butter and yeast', amount: 60000},
    {category: 'Utilities', description: 'Electricity and LPG for the ovens', amount: 25000}]}).reference;
  submitBudget(supplies, officer);
  reviewBudget(supplies, 'Approve', approver, 'Approved for December production.');
  const record = (type, lineId, amount, date, description, receipt, accountId) =>
    recordTransaction(supplies, {type, lineId, amount, date, description, receipt, accountId, by: officer}).reference;
  const wrong = record('Payment', 'L1', 1000, '2026-12-04', 'Yeast, 5 kg', 'OR-1025', cashAccountId);
  voidTransaction(supplies, wrong, 'Wrong amount entered; re-recorded as OR-1026.', officer);
  record('Payment', 'L1', 950, '2026-12-04', 'Yeast, 5 kg', 'OR-1026', cashAccountId);
}

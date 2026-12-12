# Finance Module

Frontend-only prototype (plain HTML, CSS and JavaScript ES modules). Data is saved in the browser with `localStorage` under keys starting with `pan-de-gaianna.finance.`. No backend, frameworks or packages. Everything lives in `modules/finance`; no other module is changed or imported.

## Pages

Open with VS Code Live Server, e.g. <http://127.0.0.1:5500/modules/finance/approvals/approvals.html>.

| Page | Who | What |
| :--- | :--- | :--- |
| `cash/` | Finance Officer | Cash on hand: opening and current balance (the bakery pays and collects in cash only, no bank) |
| `reports/` | Finance Officer, approver | Tabs: income statement and cash flow (past dates only), with CSV export |
| `approvals/` | Approver (admin or authorized employee) | Tabs: purchase orders from Purchasing (approve or reject) and payroll from HR (release each salary in cash, or return it) |

There is no login (that needs a backend). Each page has a **Your name** box; the name is saved on every action and used to block self-approval.

## Budgets: connected from another module

The Budgets & Expenses page was removed from Finance. Another module will create budgets and record spending, and Finance keeps the data and rules. That module should import these functions from `modules/finance/data/finance-store.js` (all names are the person acting, typed or from login):

| Step | Function |
| :--- | :--- |
| Create or edit a draft | `saveBudgetDraft({reference?, title, branch, periodStart, periodEnd, lines: [{category, description, amount}], by})` |
| Send for approval | `submitBudget(reference, by)` |
| Record money after approval | `recordTransaction(reference, {type: 'Payment' or 'Collection', lineId, amount, date, description, receipt, accountId, by})` |
| Fix a mistake | `voidTransaction(reference, transactionReference, reason, by)` |
| Ask for more money | `requestIncrease(reference, {lineId, amount, reason, by})` |
| Hand in the report | `submitExpenseReport(reference, by, note)` |
| Read | `listBudgets()`, `getBudget(reference)`, `budgetSummary(budget)`, `displayStatus(budget)`, `expenseCategories` |

Budget proposals have no screen: `reviewBudget` is used only by the sample data to approve BUD-001.

**Not yet on any screen:** `reviewIncrease` (approve a budget increase) and `verifyExpenseReport` (check an expense report). After `requestIncrease` or `submitExpenseReport`, a budget waits until the connecting module, or a future Finance screen, calls these. Approved budgets show in Reports → Budget vs actual, and their payments and collections show in Cash & Bank.

## Controls

- No spending without an approved budget, and never above a line's approved amount.
- Nobody approves or verifies their own budget, increase or report.
- Reject / revise / return / void need a note. Nothing is deleted; voided records stay in history.
- OR / receipt numbers are used once across all active payments and collections.
- No future-dated transactions or collections. Money is rounded to 2 decimals (PHP).
- A payment is refused when it is more than the cash on hand.

## Budget workflow

1. Draft (overlap warning) → 2. Submit → 3. Approve / Reject / Request revision → 4. Record transactions → 5. Void mistakes → 6. Request increase (approved separately) → 7. Submit expense report (no-spend allowed; `Report overdue` after period end) → 8. Verify / Return → 9. Owner KPIs.

Payables (supplier bills) was removed by decision of the Finance owner; supplier payments are recorded as budget payments.

## Accounting model

The ledger (`data/reports.js`) is derived from the source records, so debits always equal credits:

| Event | Debit | Credit |
| :--- | :--- | :--- |
| Budget payment | Expense · category | Cash on hand |
| Budget collection | Cash on hand | Other income |

**No accounts receivable.** Customers pay on the spot (no pay-later), so Finance has no customer invoices. Sales and their VAT are recorded by the Sales module. Keep books of accounts and receipts for 10 years.

## Owner KPIs

`financeKpis()` in `data/finance-store.js` returns: approved budget, actual/verified/unverified spend, % used, variance by category, cash on hand, collections this month, net income this month, pending approvals, returned and overdue reports.

## Files

- `data/state.js`: storage and shared validation
- `data/finance-store.js`: budgets, transactions, approvals, KPIs
- `data/cash.js`, `data/reports.js`
- `data/sample-data.js`: bakery sample records (Cash on hand only, 1 approved budget, 2 yeast payments, one of them voided), plus a sample HR weekly payroll for Monday Nov 30 to Saturday Dec 5, 2026 at ₱300 a day for the one branch, Pres. Magsaysay (Main Branch): 7 employees (Maria Santos, Carlo Reyes, Ana Dela Cruz, Jose Villanueva, Liza Bautista, Ramon Garcia, Grace Mendoza), 6 days = ₱1,800 each, ₱12,600 in all written into HR's `pdg_hr_payroll_v1` as distributed and not yet released, and 5 purchase orders put in `gis_purchasing_branch-pan-de-gaianna-main` as Pending Finance (Purchasing's demo PO-2026-002 cooking oil ₱1,450, plus PO-2026-003 flour and margarine ₱13,400, PO-2026-004 eggs and milk ₱936, PO-2026-005 sugar ₱1,040, PO-2026-006 yeast and baking powder ₱970, marked `financeSample`). Remove takes the payroll and these orders out again; HR's and Purchasing's other records stay. Pages start empty; the **Load sample data** button in the sidebar replaces this browser's Finance records with them; **Remove sample data** empties Finance again
- `data/payroll-link.js`: payroll that HR distributes (`pdg_hr_payroll_v1`) waits on Approvals as one batch per week and branch. Bakery pay rules: the week runs Monday to Saturday, a fixed 6 days, salary = daily rate × 6, paid in cash from Cash on hand on Saturday. Each employee's salary is released one by one (**Release** on the employee's row, its own PAY reference and cash movement); a release is blocked before the Saturday, for a week that is not Monday to Saturday, when a salary is not 6 days × daily rate, when Cash on hand lacks the money, or when a record was already paid; it books Salaries and marks HR's records `financeStatus: Released`. **View details** shows each employee's rate, days and salary. **Return** sends one employee's salary back to HR and needs a reason in the note
- `data/sales-link.js`: income comes from the Sales module (`pan-de-gaianna.sales.v1`, read only). Every paid Sales payment is cash, so each business day's payments become one collection into Cash on hand (`SALES-YYYY-MM-DD`) and **Sales** income on the Income statement and Cash flow. **Load sample data** adds 6 sample POS cash sales (Dec 5, 7 and 8, 2026; ₱7,450) to Sales' saved data with `FINSAMPLE` ids; **Remove sample data** takes only those out
- `data/purchasing-link.js`: purchase orders that Purchasing sends with status `Pending Finance`, shown on Approvals. Approve or Reject writes back only `status`, `financeStatus`, `financeDecisionAt`, `financeDecisionBy` and `financeDecisionNote` into Purchasing's `gis_purchasing_<branchId>` browser data, as Purchasing's README asks
- `components/finance-ui.js`: DOM helpers, Finance sidebar and header
- `components/icons.js`: local SVG icons
- `styles/finance.css`: copies the Operations look (sidebar, header, panels, tables, buttons, tabs, breakpoints) without importing it

## Tests

```powershell
node --test modules/finance/data/tests/*.test.mjs
```

Node's built-in test runner only; no npm install. Note: a `package.json` with `"type": "commonjs"` in a parent folder (outside this repo) makes Node treat `.js` files as CommonJS and the tests fail to load. Run them where no such parent file applies.

## Requests to other teams

- **Owner website:** read `financeKpis()` from `modules/finance/data/finance-store.js` to show the KPIs.
- **Core / Admin:** a real login and roles, so "Your name" can be replaced by the signed-in user and self-approval is enforced securely.
- **Main navigation:** add a link to `modules/finance/approvals/approvals.html`.
- **Sales:** daily sales totals, so the income statement can include sales.
- **Backend (later):** replace `readState`/`writeState` in `data/state.js` with real service calls.

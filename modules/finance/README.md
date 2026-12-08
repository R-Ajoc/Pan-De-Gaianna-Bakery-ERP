# Finance Module

Frontend-only prototype (plain HTML, CSS and JavaScript ES modules). Data is saved in the browser with `localStorage` under keys starting with `pan-de-gaianna.finance.`. No backend, frameworks or packages. Everything lives in `modules/finance`; no other module is changed or imported.

## Pages

Open with VS Code Live Server, e.g. <http://127.0.0.1:5500/modules/finance/approvals/approvals.html>.

| Page | Who | What |
| :--- | :--- | :--- |
| `cash/` | Finance Officer | Cash/bank accounts, balances, bank reconciliation |
| `reports/` | Finance Officer, approver | Tabs: income statement, cash flow, budget vs actual, with CSV export |
| `approvals/` | Approver (admin or authorized employee) | Approve, reject or request revision of budget proposals |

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

Approving or rejecting a proposal stays on Finance's **Approvals** page (`reviewBudget`).

**Not yet on any screen:** `reviewIncrease` (approve a budget increase) and `verifyExpenseReport` (check an expense report). After `requestIncrease` or `submitExpenseReport`, a budget waits until the connecting module, or a future Finance screen, calls these. Approved budgets show in Reports → Budget vs actual, and their payments and collections show in Cash & Bank.

## Controls

- No spending without an approved budget, and never above a line's approved amount.
- Nobody approves or verifies their own budget, increase or report.
- Reject / revise / return / void need a note. Nothing is deleted; voided records stay in history.
- OR / receipt numbers are used once across all active payments and collections.
- No future-dated transactions or collections. Money is rounded to 2 decimals (PHP).
- Bank reconciliation saves only when the cleared balance equals the statement balance.

## Budget workflow

1. Draft (overlap warning) → 2. Submit → 3. Approve / Reject / Request revision → 4. Record transactions → 5. Void mistakes → 6. Request increase (approved separately) → 7. Submit expense report (no-spend allowed; `Report overdue` after period end) → 8. Verify / Return → 9. Owner KPIs.

Payables (supplier bills) was removed by decision of the Finance owner; supplier payments are recorded as budget payments.

## Accounting model

The ledger (`data/reports.js`) is derived from the source records, so debits always equal credits:

| Event | Debit | Credit |
| :--- | :--- | :--- |
| Budget payment | Expense · category | Cash/bank account |
| Budget collection | Cash/bank account | Other income |

**No accounts receivable.** Customers pay on the spot (no pay-later), so Finance has no customer invoices. Sales and their VAT are recorded by the Sales module. Keep books of accounts and receipts for 10 years.

## Owner KPIs

`financeKpis()` in `data/finance-store.js` returns: approved budget, actual/verified/unverified spend, % used, variance by category, cash on hand, bank balance, collections this month, net income this month, pending approvals, returned and overdue reports.

## Files

- `data/state.js`: storage and shared validation
- `data/finance-store.js`: budgets, transactions, approvals, KPIs
- `data/cash.js`, `data/reports.js`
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

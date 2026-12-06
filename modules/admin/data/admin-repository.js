// Temporary fixture data. Replace these functions with agreed service contracts;
// do not put cross-module business data directly in the view layer.
const dashboard = Object.freeze({
  kpis: [
    { label: 'Needs attention', value: 5, tone: 'danger' },
    { label: 'Handled automatically today', value: 214, tone: 'success' },
    { label: 'Pending approvals', value: 3, tone: 'warning' },
    { label: 'Failed events', value: 2, tone: 'danger' },
  ],
  attention: [
    { title: '3 approvals waiting', detail: 'Oldest: Ensaymada price ₱40 → ₱45', action: 'Review', href: '../approvals/approvals.html' },
    { title: '2 events in the failed queue', detail: 'Inventory → Purchasing (timeout)', action: 'Open', href: '../integrations/integrations.html' },
    { title: '2 temporary accesses expire in 3 days', detail: 'Inventory Clerk, Cashier', action: 'Review', href: '../roles/roles.html' },
    { title: 'Security alert', detail: '3 failed logins for rico.b at 08:02', action: 'Open', href: '../audit-logs/audit-logs.html' },
    { title: 'Supplier auto-held', detail: 'FreshFarm Eggs, score 64% (limit 70%)', action: 'Open', href: '../suppliers/suppliers.html' },
  ],
  automated: [
    { title: 'Accounts created from HR hires', detail: 'Role assigned from job position, invite sent', value: '3' },
    { title: 'Accounts deactivated after resignation', detail: 'Sessions ended, access removed', value: '1' },
    { title: 'Failed deliveries retried by the hub', detail: 'Delivered without anyone clicking', value: '41' },
    { title: 'Low-risk alerts auto-closed', detail: 'Matched a known safe pattern', value: '12' },
    { title: 'Nightly backup', detail: 'Completed 02:00, verified', value: 'Done' },
  ],
});

export function getAdminDashboard() {
  return dashboard;
}

// Static sample data for the Administration prototype. Each getter returns a
// fresh clone so page-level changes remain session-only and reset on reload.
const dashboard = {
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
};

const users = [
  { employeeId: 'EMP-001', fullName: 'Mia Santos', username: 'mia.santos', role: 'owner', status: 'active', lastActivity: '2026-12-07T14:18:00+08:00' },
  { employeeId: 'EMP-014', fullName: 'Paolo Reyes', username: 'paolo.r', role: 'cashier', status: 'active', lastActivity: '2026-12-07T13:42:00+08:00' },
  { employeeId: 'EMP-018', fullName: 'Ana Mendoza', username: 'ana.m', role: 'baker', status: 'active', lastActivity: '2026-12-07T12:31:00+08:00' },
  { employeeId: 'EMP-022', fullName: 'Rico Bautista', username: 'rico.b', role: 'cashier', status: 'inactive', lastActivity: '2026-12-06T08:02:00+08:00' },
  { employeeId: 'EMP-027', fullName: 'Liza Cruz', username: 'liza.c', role: 'baker', status: 'active', lastActivity: '2026-12-07T10:06:00+08:00' },
  { employeeId: 'EMP-031', fullName: 'Noel Garcia', username: 'noel.g', role: 'baker', status: 'inactive', lastActivity: '2026-11-28T16:15:00+08:00' },
];

const permissions = {
  owner: { Dashboard: ['View', 'Add', 'Edit', 'Delete', 'Print'], Sales: ['View', 'Add', 'Edit', 'Delete', 'Print'], Inventory: ['View', 'Add', 'Edit', 'Delete', 'Print'], Purchasing: ['View', 'Add', 'Edit', 'Delete', 'Print'], Operations: ['View', 'Add', 'Edit', 'Delete', 'Print'], Finance: ['View', 'Add', 'Edit', 'Delete', 'Print'], HR: ['View', 'Add', 'Edit', 'Delete', 'Print'], Administration: ['View', 'Add', 'Edit', 'Delete', 'Print'] },
  cashier: { Dashboard: ['View'], Sales: ['View', 'Add', 'Edit', 'Print'], Inventory: ['View'], Purchasing: [], Operations: [], Finance: ['View'], HR: [], Administration: [] },
  baker: { Dashboard: ['View'], Sales: [], Inventory: ['View', 'Add', 'Edit', 'Print'], Purchasing: ['View'], Operations: ['View', 'Add', 'Edit', 'Print'], Finance: [], HR: [], Administration: [] },
};

const products = [
  { id: 'PRD-001', name: 'Classic Pandesal', category: 'Bread', price: 5, description: 'Soft Filipino bread roll baked fresh each morning.', status: 'available' },
  { id: 'PRD-006', name: 'Cheese Ensaymada', category: 'Pastry', price: 45, description: 'Buttery brioche topped with cheese and sugar.', status: 'available' },
  { id: 'PRD-011', name: 'Ube Cheese Pandesal', category: 'Bread', price: 18, description: 'Purple yam bread roll with a creamy cheese center.', status: 'available' },
  { id: 'PRD-015', name: 'Chocolate Crinkles', category: 'Cookies', price: 12, description: 'Fudgy chocolate cookie with powdered sugar.', status: 'available' },
  { id: 'PRD-019', name: 'Mango Cream Cake', category: 'Cake', price: 680, description: 'Light chiffon layered with mango and whipped cream.', status: 'unavailable' },
  { id: 'PRD-023', name: 'Spanish Bread', category: 'Bread', price: 10, description: 'Rolled bread with a sweet buttery filling.', status: 'available' },
  { id: 'PRD-028', name: 'Brewed Barako Coffee', category: 'Beverage', price: 65, description: 'Freshly brewed local Liberica coffee.', status: 'available' },
];

const suppliers = [
  { id: 'SUP-001', name: 'Gintong Harvest Milling', phone: '+63 917 410 2301', email: 'orders@gintongharvest.ph', address: 'Quezon City, Metro Manila', ingredients: ['Bread flour', 'Cake flour', 'Whole wheat flour'] },
  { id: 'SUP-004', name: 'FreshFarm Eggs', phone: '+63 918 330 1194', email: 'sales@freshfarmeggs.ph', address: 'San Jose, Batangas', ingredients: ['Large eggs', 'Salted eggs'] },
  { id: 'SUP-007', name: 'Dairy Best Trading', phone: '+63 917 822 6640', email: 'hello@dairybest.ph', address: 'Santa Rosa, Laguna', ingredients: ['Butter', 'Cream cheese', 'Fresh milk'] },
  { id: 'SUP-010', name: 'Matamis Ingredients Co.', phone: '+63 905 175 8012', email: 'supply@matamis.ph', address: 'Makati City, Metro Manila', ingredients: ['White sugar', 'Brown sugar', 'Cocoa powder'] },
  { id: 'SUP-012', name: 'Luzon Fruit Produce', phone: '+63 922 603 7781', email: 'dispatch@luzonfruit.ph', address: 'Guiguinto, Bulacan', ingredients: ['Mango', 'Ube halaya', 'Calamansi'] },
];

const configuration = {
  businessName: 'Pan De Gaianna Bakery', contactNumber: '+63 917 555 0148', businessAddress: 'Santa Rosa, Laguna, Philippines', receiptFooter: 'Maraming salamat! Baked fresh for you.',
  currency: 'PHP', timezone: 'Asia/Manila', dateFormat: 'MM/DD/YYYY', language: 'English', lowStockWarning: 10, defaultUnit: 'piece', allowGcash: true,
};

const auditLogs = [
  { id: 'AUD-1048', timestamp: '2026-12-07T14:18:00+08:00', user: 'Mia Santos', role: 'Owner', action: 'Updated account', module: 'Administration', recordId: 'EMP-022', result: 'Success', description: 'Changed Rico Bautista’s account status from active to inactive after reviewing failed sign-in attempts.' },
  { id: 'AUD-1047', timestamp: '2026-12-07T13:42:00+08:00', user: 'Paolo Reyes', role: 'Cashier', action: 'Completed sale', module: 'Sales', recordId: 'SAL-9081', result: 'Success', description: 'Completed a ₱485.00 counter sale and sent the transaction to Inventory and Finance.' },
  { id: 'AUD-1046', timestamp: '2026-12-07T12:31:00+08:00', user: 'Ana Mendoza', role: 'Baker', action: 'Closed batch', module: 'Operations', recordId: 'BAT-2407', result: 'Success', description: 'Recorded 238 accepted pieces and 2 rejected pieces for the Classic Pandesal production batch.' },
  { id: 'AUD-1045', timestamp: '2026-12-07T11:54:00+08:00', user: 'System Integration', role: 'System', action: 'Synchronized stock', module: 'Inventory', recordId: 'INT-001', result: 'Success', description: 'Deducted sold quantities from available product stock after Sales synchronization.' },
  { id: 'AUD-1044', timestamp: '2026-12-07T10:25:00+08:00', user: 'Mia Santos', role: 'Owner', action: 'Updated product', module: 'Administration', recordId: 'PRD-006', result: 'Success', description: 'Changed Cheese Ensaymada selling price from ₱40.00 to ₱45.00.' },
  { id: 'AUD-1043', timestamp: '2026-12-07T08:02:00+08:00', user: 'Rico Bautista', role: 'Cashier', action: 'Sign-in attempt', module: 'Administration', recordId: 'EMP-022', result: 'Failed', description: 'Sign-in was rejected after an incorrect password. This was the third failed attempt within 15 minutes.' },
  { id: 'AUD-1042', timestamp: '2026-12-06T16:40:00+08:00', user: 'System Integration', role: 'System', action: 'Delivered purchase receipt', module: 'Purchasing', recordId: 'INT-003', result: 'Success', description: 'Forwarded received ingredient quantities from Purchasing to Inventory.' },
  { id: 'AUD-1041', timestamp: '2026-12-06T15:12:00+08:00', user: 'System Integration', role: 'System', action: 'Finance delivery', module: 'Integrations', recordId: 'INT-002', result: 'Failed', description: 'Could not deliver the Sales summary to Finance because the destination timed out.' },
];

const integrations = [
  { id: 'INT-001', source: 'Sales', destination: 'Inventory', sharedData: 'Sold product quantities', schedule: 'Real time', lastUpdate: '2026-12-07T13:42:30+08:00', status: 'Connected', errorMessage: '' },
  { id: 'INT-002', source: 'Sales', destination: 'Finance', sharedData: 'Sales totals and payment methods', schedule: 'Every 15 minutes', lastUpdate: '2026-12-07T13:30:00+08:00', status: 'Error', errorMessage: 'Finance endpoint timed out after three retries.' },
  { id: 'INT-003', source: 'Purchasing', destination: 'Inventory', sharedData: 'Received ingredient quantities', schedule: 'Every 30 minutes', lastUpdate: '2026-12-07T13:30:00+08:00', status: 'Connected', errorMessage: '' },
  { id: 'INT-004', source: 'Operations', destination: 'Inventory', sharedData: 'Ingredient usage and finished goods', schedule: 'Real time', lastUpdate: '2026-12-07T12:31:18+08:00', status: 'Connected', errorMessage: '' },
  { id: 'INT-005', source: 'HR', destination: 'Finance', sharedData: 'Attendance and payroll inputs', schedule: 'Daily at 18:00', lastUpdate: '2026-12-06T18:00:00+08:00', status: 'Paused', errorMessage: 'Paused during payroll policy review.' },
];

const integrationErrors = [
  { timestamp: '2026-12-07T13:15:00+08:00', connectionId: 'INT-002', route: 'Sales → Finance', description: 'Destination timed out after three retries.', status: 'Open' },
  { timestamp: '2026-12-07T09:45:00+08:00', connectionId: 'INT-002', route: 'Sales → Finance', description: 'Payment-method summary was temporarily unavailable.', status: 'Resolved' },
  { timestamp: '2026-12-06T17:02:00+08:00', connectionId: 'INT-004', route: 'Operations → Inventory', description: 'Batch reference was retried after a short connection loss.', status: 'Resolved' },
];

function clone(value) { return JSON.parse(JSON.stringify(value)); }

export const getAdminDashboard = () => clone(dashboard);
export const getUserAccounts = () => clone(users);
export const getRolePermissions = () => clone(permissions);
export const getProducts = () => clone(products);
export const getSuppliers = () => clone(suppliers);
export const getConfiguration = () => clone(configuration);
export const getAuditLogs = () => clone(auditLogs);
export const getIntegrations = () => clone(integrations);
export const getIntegrationErrors = () => clone(integrationErrors);

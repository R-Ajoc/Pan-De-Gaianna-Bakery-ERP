export const seedSuppliers = Object.freeze([
  { id: 1, name: 'Cebu Baking Supplies', contact: '0917 555 0101', email: 'orders@cebubaking.example', categories: 'Flour, baking ingredients', lead: 2, preferred: true, active: true },
  { id: 2, name: 'Island Dairy Trading', contact: '0922 555 0182', email: 'sales@islanddairy.example', categories: 'Dairy, beverages', lead: 1, preferred: true, active: true },
  { id: 3, name: 'Golden Pantry Wholesale', contact: '032 555 0144', email: 'goldenpantry@example.com', categories: 'Sugar, oil, dry goods', lead: 3, preferred: true, active: true },
  { id: 4, name: 'QuickMart Convenience Store', contact: '-', email: '-', categories: 'Emergency / spot purchases', lead: 0, preferred: false, active: true },
]);

export const seedOrders = Object.freeze([
  { id: 'PO-2026-001', supplierId: 1, source: 'Scheduled bulk order', date: '2026-12-02', expected: '2026-12-04', status: 'Received', items: [{ name: 'Bread flour', qty: 5, unit: 'sacks', price: 1250 }, { name: 'White sugar', qty: 10, unit: 'kg', price: 68 }], received: '2026-12-04', notes: 'Regular weekly restock' },
  { id: 'PO-2026-002', supplierId: 2, source: 'Scheduled bulk order', date: '2026-12-03', expected: '2026-12-05', status: 'Approved', items: [{ name: 'Condensed milk', qty: 24, unit: 'cans', price: 58 }, { name: 'Cheddar cheese', qty: 4, unit: 'kg', price: 390 }], notes: '' },
  { id: 'PO-2026-003', supplierId: 4, source: 'Emergency purchase', date: '2026-12-04', expected: '2026-12-04', status: 'Received', items: [{ name: 'Margarine', qty: 3, unit: 'kg', price: 185 }], received: '2026-12-04', notes: 'Urgent replenishment' },
  { id: 'PO-2026-004', supplierId: 3, source: 'Spot purchase', date: '2026-12-05', expected: '2026-12-08', status: 'Pending', items: [{ name: 'Cooking oil', qty: 10, unit: 'liters', price: 145 }, { name: 'White sugar', qty: 15, unit: 'kg', price: 68 }], notes: '' },
  { id: 'PO-2026-005', supplierId: 1, source: 'Scheduled bulk order', date: '2026-11-18', expected: '2026-11-20', status: 'Cancelled', items: [{ name: 'Bread flour', qty: 4, unit: 'sacks', price: 1230 }], notes: 'Cancelled by manager' },
]);

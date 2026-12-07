// Temporary local fixtures. Replace this catalog through the Admin/Inventory boundary.
export const demoCashier = Object.freeze({ id: 'CASHIER-DEMO-001', firstName: 'Mia', fullName: 'Mia Santos (Demo)', initials: 'MS', role: 'Cashier · Demo' });

export const salesProducts = Object.freeze([
  Object.freeze({ productId: 'PRD-001', name: 'Pandesal', recipeReference: 'RCP-001', category: 'plain-rolls', priceCentavos: 500, initialStock: 100 }),
  Object.freeze({ productId: 'PRD-002', name: 'Spanish Bread', recipeReference: 'RCP-002', category: 'filled', priceCentavos: 1000, initialStock: 30 }),
  Object.freeze({ productId: 'PRD-003', name: 'Ensaymada', recipeReference: 'RCP-003', category: 'sweet', priceCentavos: 1500, initialStock: 20 }),
]);

export const emptySalesData = () => ({ version: 1, transactions: [], preOrders: [], payments: [], stockMovements: [] });

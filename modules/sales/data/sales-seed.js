import { getCurrentUser } from '../../../core/auth/session.js';

// Local fixtures only. These initial quantities are demo units, not verified bakery inventory.
export const demoCashier = Object.freeze({ id: 'CASHIER-DEMO-001', firstName: 'Mia', fullName: 'Mia Santos (Demo)', initials: 'MS', role: 'Cashier · Demo' });

export function currentCashier() {
  const user = getCurrentUser();
  if (!user) return demoCashier;
  const names = user.fullName.split(/\s+/).filter(Boolean);
  return Object.freeze({
    id: user.employeeId,
    employeeId: user.employeeId,
    firstName: names[0] || user.fullName,
    fullName: user.fullName,
    initials: names.slice(0, 2).map(name => name[0]).join('').toUpperCase(),
    role: user.role,
  });
}

const freezeProduct = product => Object.freeze(product);

// The official PDF transcription is the sole source for active names, categories, packaging and prices.
// Existing IDs are retained only for the established Ensaymada and case-only Choco german identities.
export const salesProducts = Object.freeze([
  freezeProduct({ productId: 'PRD-056', name: 'Choco lanay', category: 'Sweet Treats & Snacks', unit: 'per piece', priceCentavos: 700, initialStock: 100, active: true }),
  freezeProduct({ productId: 'PRD-057', name: 'Crinkles', category: 'Sweet Treats & Snacks', unit: 'per piece', priceCentavos: 700, initialStock: 100, active: true }),
  freezeProduct({ productId: 'PRD-058', name: 'Donut', category: 'Sweet Treats & Snacks', unit: 'per piece', priceCentavos: 700, initialStock: 100, active: true }),
  freezeProduct({ productId: 'PRD-059', name: 'Polvoron', category: 'Sweet Treats & Snacks', unit: 'per piece', priceCentavos: 700, initialStock: 100, active: true }),
  freezeProduct({ productId: 'PRD-060', name: 'Shakoy', category: 'Sweet Treats & Snacks', unit: 'per piece', priceCentavos: 700, initialStock: 100, active: true }),
  freezeProduct({ productId: 'PRD-061', name: 'Pan burikat', category: 'Sweet Treats & Snacks', unit: 'per piece', priceCentavos: 800, initialStock: 100, active: true }),
  freezeProduct({ productId: 'PRD-016', name: 'Choco german', category: 'Specialty Breads & Packs', unit: 'per pack', priceCentavos: 1200, initialStock: 100, active: true }),
  freezeProduct({ productId: 'PRD-003', name: 'Ensaymada', recipeReference: 'RCP-003', category: 'Specialty Breads & Packs', unit: 'per piece', priceCentavos: 1200, initialStock: 100, active: true }),
  freezeProduct({ productId: 'PRD-062', name: 'Kingroll', category: 'Specialty Breads & Packs', unit: 'per pack', priceCentavos: 1200, initialStock: 40, active: true }),
  freezeProduct({ productId: 'PRD-063', name: 'Papaya', category: 'Specialty Breads & Packs', unit: 'per piece', priceCentavos: 1200, initialStock: 100, active: true }),
  freezeProduct({ productId: 'PRD-064', name: 'Raisin bread', category: 'Specialty Breads & Packs', unit: 'per piece', priceCentavos: 1200, initialStock: 100, active: true }),
  freezeProduct({ productId: 'PRD-065', name: 'Star bread', category: 'Specialty Breads & Packs', unit: 'per piece', priceCentavos: 1200, initialStock: 100, active: true }),
  freezeProduct({ productId: 'PRD-066', name: 'Banana cake', category: 'Premium Pastries', unit: 'per slice', priceCentavos: 1500, initialStock: 100, active: true }),
  freezeProduct({ productId: 'PRD-067', name: 'Torta', category: 'Premium Pastries', unit: 'per piece', priceCentavos: 1500, initialStock: 100, active: true }),
  freezeProduct({ productId: 'PRD-068', name: 'Cinamon', category: 'Premium Pastries', unit: 'per piece', priceCentavos: 1800, initialStock: 100, active: true }),
  freezeProduct({ productId: 'PRD-069', name: 'Pan de leche', category: 'Premium Pastries', unit: 'per piece / pack', priceCentavos: 2800, initialStock: 40, active: true }),
  freezeProduct({ productId: 'PRD-070', name: 'Sliced bread', category: 'Loaves & Whole Cakes', unit: 'per loaf', priceCentavos: 6000, initialStock: 20, active: true }),
  freezeProduct({ productId: 'PRD-071', name: 'Banana cake', category: 'Loaves & Whole Cakes', unit: 'whole cake', priceCentavos: 12000, initialStock: 5, active: true }),
  freezeProduct({ productId: 'PRD-072', name: 'Softdrinks', category: 'Beverages', unit: 'per bottle', priceCentavos: 2000, initialStock: 48, active: true }),
  freezeProduct({ productId: 'PRD-073', name: 'Water bottle', category: 'Beverages', unit: 'per bottle', priceCentavos: 2500, initialStock: 48, active: true }),
]);

// Frozen catalog identities keep old stock movement IDs resolvable. This archive is never offered for new sales.
// Quantities reflect the last committed local demo fixtures and are not real inventory.
export const retiredSalesProducts = Object.freeze([
  freezeProduct({ productId: 'PRD-001', name: 'Pandesal', recipeReference: 'RCP-001', category: 'bread', priceCentavos: 500, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-002', name: 'Spanish Bread', recipeReference: 'RCP-002', category: 'bread', priceCentavos: 1000, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-004', name: 'King Roll', category: 'bread', priceCentavos: 600, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-005', name: 'Pan de Julia', category: 'bread', priceCentavos: 600, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-006', name: 'Hawaiian Bread', category: 'bread', priceCentavos: 600, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-007', name: 'Hopia', category: 'bread', priceCentavos: 500, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-008', name: 'Siacoy', category: 'bread', priceCentavos: 500, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-009', name: 'Francis Orig', category: 'bread', priceCentavos: 500, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-010', name: 'Chocolate Crinkles', category: 'bread', priceCentavos: 600, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-011', name: 'Fig Pie', category: 'bread', priceCentavos: 500, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-012', name: 'Everlasting', category: 'bread', priceCentavos: 500, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-013', name: 'Elorde', category: 'bread', priceCentavos: 500, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-014', name: 'Mushroom', category: 'bread', priceCentavos: 500, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-015', name: 'Corn Bread', category: 'bread', priceCentavos: 500, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-017', name: 'Binangkal', category: 'bread', priceCentavos: 500, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-018', name: 'Papaya Bread', category: 'bread', priceCentavos: 500, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-019', name: 'Cheese Bread', category: 'bread', priceCentavos: 600, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-020', name: 'Yoyo', category: 'bread', priceCentavos: 600, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-021', name: 'Pan de Coco', category: 'bread', priceCentavos: 600, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-022', name: 'Graciosa Loaf', category: 'bread', priceCentavos: 2800, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-023', name: 'Pepsi 1.5L', category: 'drinks', priceCentavos: 7500, initialStock: 27, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-024', name: 'Coke 1.5L', category: 'drinks', priceCentavos: 7500, initialStock: 27, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-025', name: 'Royal 1.5L', category: 'drinks', priceCentavos: 7500, initialStock: 27, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-026', name: 'Sprite 1.5L', category: 'drinks', priceCentavos: 7500, initialStock: 27, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-027', name: 'Mountain Dew 1.5L', category: 'drinks', priceCentavos: 7500, initialStock: 27, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-028', name: 'Coke Mismo', category: 'drinks', priceCentavos: 1500, initialStock: 36, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-029', name: 'Royal Mismo', category: 'drinks', priceCentavos: 1500, initialStock: 36, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-030', name: 'Sprite Mismo', category: 'drinks', priceCentavos: 1500, initialStock: 36, unit: 'units', active: false, sellable: false }),
  ...[
    ['Cornetto Disc Matcha Crumble', 2500, 24], ['Cornetto Disc Choco Almond', 2500, 24], ['Cornetto Disc Choco Cookies', 2500, 24], ['Cornetto Disc Cookies and Cream', 2500, 24],
    ['Selecta Limited Edition Tres Leches 1.3L', 35000, 10], ['Selecta Limited Edition Strawberry Cheesecake 1.3L', 35000, 10], ['Selecta Limited Edition Tiramisu 1.3L', 35000, 10],
    ['Selecta Cup Choco', 2500, 15], ['Selecta Cup Boom Boom Chocolate', 2500, 15], ['Selecta Cup Boom Boom Cookies and Cream', 2500, 15], ['Selecta Cup Crunchy Max', 2500, 15],
    ['3-in-1 Birthday Ice Cream 750ml', 14000, 10], ['Selecta Creamdae Cookies 1.3L', 24500, 15], ['Selecta Creamdae Rocky Road 1.3L', 24500, 15],
    ['Supreme Cookies and Cream 1.4L', 35000, 15], ['Supreme Choco Almond Fudge 1.4L', 35000, 15], ['Supreme Coffee Crumble 1.4L', 35000, 15], ['Supreme Rocky Road 1.4L', 35000, 15], ['Supreme Double Dutch 1.4L', 35000, 15], ['Supreme Super Thick Vanilla 1.4L', 35000, 15], ['Supreme Super Thick Avocado 1.4L', 35000, 15], ['Supreme Super Thick Neapolitan 1.4L', 35000, 15],
  ].map(([name, priceCentavos, initialStock], index) => freezeProduct({ productId: `PRD-${String(index + 31).padStart(3, '0')}`, name, category: 'ice-cream', priceCentavos, initialStock, unit: 'units', active: false, sellable: false })),
  freezeProduct({ productId: 'PRD-053', name: 'Coffee (Cup)', category: 'beverages', priceCentavos: 1500, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-054', name: 'Milo (Cup)', category: 'beverages', priceCentavos: 1500, initialStock: 100, unit: 'units', active: false, sellable: false }),
  freezeProduct({ productId: 'PRD-055', name: 'Energen (Cup)', category: 'beverages', priceCentavos: 1500, initialStock: 100, unit: 'units', active: false, sellable: false }),
]);

export const salesCategoryLabels = Object.freeze([
  'Sweet Treats & Snacks', 'Specialty Breads & Packs', 'Premium Pastries', 'Loaves & Whole Cakes', 'Beverages',
]);

export const emptySalesData = () => ({ version: 1, transactions: [], preOrders: [], payments: [], stockMovements: [] });

// Provisional UI groupings; not an exhaustive classification of Cebuano breads.
export const sampleRecipeCategories = [
  { id: 'plain-rolls', label: 'Plain breads and rolls' },
  { id: 'filled', label: 'Filled breads' },
  { id: 'sweet', label: 'Sweet breads' },
];

// Illustrative formulas and instructions, not validated production procedures.
export const sampleRecipes = [
  { reference: 'RCP-001', productName: 'Pandesal', name: 'Classic Pandesal', categoryId: 'plain-rolls', yieldQuantity: 500, yieldUnit: 'pcs', instructions: {
    mixing: 'Knead until smooth and elastic.\nCoat the shaped rolls lightly with breadcrumbs.',
    proofing: 'Allow the shaped rolls to become puffy before baking; check the dough rather than relying on time alone.',
    bakingTemperature: '180 °C', bakingDuration: '15–20 minutes',
    finishing: 'Cool on a wire rack before packing.',
  }, ingredients: [
    { name: 'Bread flour', quantity: 15, unit: 'kg' },
    { name: 'Water', quantity: 9, unit: 'L' },
    { name: 'Sugar', quantity: 1.5, unit: 'kg' },
    { name: 'Instant yeast', quantity: 180, unit: 'g' },
    { name: 'Salt', quantity: 225, unit: 'g' },
    { name: 'Vegetable oil', quantity: 750, unit: 'mL' },
    { name: 'Breadcrumbs', quantity: 1, unit: 'kg' },
  ] },
  { reference: 'RCP-002', productName: 'Spanish Bread', name: 'Butter-filled Spanish Bread', categoryId: 'filled', yieldQuantity: 240, yieldUnit: 'pcs', instructions: {
    mixing: 'Let the butter filling cool before spreading.\nRoll evenly and place seam-side down on the tray.',
    proofing: 'Leave space between rolls and proof until visibly expanded, keeping the filling enclosed.',
    bakingTemperature: '175 °C', bakingDuration: '18–22 minutes',
    finishing: 'Allow the filling to cool before handling or packing.',
  }, ingredients: [
    { name: 'Bread flour', quantity: 8, unit: 'kg' },
    { name: 'Milk', quantity: 4, unit: 'L' },
    { name: 'Sugar', quantity: 1.2, unit: 'kg' },
    { name: 'Instant yeast', quantity: 100, unit: 'g' },
    { name: 'Salt', quantity: 120, unit: 'g' },
    { name: 'Butter', quantity: 1.5, unit: 'kg' },
    { name: 'Brown sugar', quantity: 1, unit: 'kg' },
    { name: 'Breadcrumbs', quantity: 800, unit: 'g' },
  ] },
  { reference: 'RCP-003', productName: 'Ensaymada', name: 'Cheese Ensaymada', categoryId: 'sweet', yieldQuantity: 120, yieldUnit: 'pcs', instructions: {
    mixing: 'Incorporate butter gradually, then shape the dough into coils without stretching it tightly.',
    proofing: 'Allow extra proofing time for the enriched dough. Wait until the coils are light and puffy.',
    bakingTemperature: '170 °C', bakingDuration: '20–25 minutes',
    finishing: 'Cool completely before applying the butter, sugar and cheese topping.',
  }, ingredients: [
    { name: 'Bread flour', quantity: 5, unit: 'kg' },
    { name: 'Milk', quantity: 2, unit: 'L' },
    { name: 'Sugar', quantity: 800, unit: 'g' },
    { name: 'Instant yeast', quantity: 75, unit: 'g' },
    { name: 'Salt', quantity: 75, unit: 'g' },
    { name: 'Butter', quantity: 1.2, unit: 'kg' },
    { name: 'Eggs', quantity: 20, unit: 'pcs' },
    { name: 'Cheddar cheese', quantity: 800, unit: 'g' },
  ] },
];

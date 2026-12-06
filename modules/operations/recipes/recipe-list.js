export function filterRecipes(recipes, query, categoryId = '') {
  const term = query.trim().toLocaleLowerCase('en-PH');
  return recipes.filter(recipe => (!categoryId || recipe.categoryId === categoryId)
    && [recipe.reference, recipe.name, recipe.productName]
      .some(value => value.toLocaleLowerCase('en-PH').includes(term)));
}

const instructionFields = [
  ['mixing', 'Mixing & handling'], ['proofing', 'Proofing'],
  ['bakingTemperature', 'Baking temperature'], ['bakingDuration', 'Baking duration'],
  ['finishing', 'Cooling & finishing'],
];

export function getInstructionEntries(instructions = {}) {
  return instructionFields.flatMap(([key, label]) => {
    const value = instructions?.[key];
    return typeof value === 'string' && value.trim() ? [{ label, value: value.trim() }] : [];
  });
}

export function formatQuantity(value) {
  return new Intl.NumberFormat('en-PH', { maximumFractionDigits: 3 }).format(value);
}

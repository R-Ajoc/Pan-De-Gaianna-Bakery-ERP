// Integration decisions for names that are NOT identical across modules.
// Exact name matches are linked automatically; everything here is a judgment call that the
// owning group should confirm. Edit this file and run `npm run reset-db` to rebuild the crosswalk.

// Branches: one canonical list. Keys are every name/ID a module uses for the branch.
export const branches = [
  { id: 'BR-001', name: 'Pres. Magsaysay (Main Branch)', aliases: {
    hr: ['Pres. Magsaysay (Main Branch)'],
    purchasing: ['branch-pan-de-gaianna-main'],
    operations: ['BR-001'],
  } },
  { id: 'BR-002', name: 'Zapatera Branch', aliases: { hr: ['Zapatera Branch'] } },
  { id: 'BR-003', name: 'Sto. Niño Branch', aliases: { hr: ['Sto. Niño Branch'] } },
];

// Product names that differ between modules but are the same product: [module name, canonical (Sales) name].
export const productAliases = [
  ['Classic Pandesal', 'Pandesal'],
];

// Product names that look alike but must stay separate products.
export const productKeepSeparate = [
  ['Crinkles', 'Chocolate Crinkles'],
  ['Papaya', 'Papaya Bread'],
];

// Ingredient names that differ between modules: alias -> canonical name.
export const ingredientAliases = {
  'Sugar': 'Refined white sugar',
  'Butter': 'Unsalted butter',
  'Instant yeast': 'Instant dry yeast',
  'Grated cheddar cheese': 'Cheddar cheese',
  'Eggs': 'Fresh eggs',
  'Salt': 'Fine iodized salt',
  'Milk': 'Fresh whole milk',
  'Powdered sugar': 'Confectioners’ / powdered sugar',
  'Milk powder': 'Powdered skim milk',
  'Brown sugar': 'Light brown sugar',
  // Names used on Purchasing's sample purchase orders.
  'White sugar': 'Refined white sugar',
  'Cooking oil': 'Vegetable oil',
};

// HR's sample employees reuse IDs that the login list gives to other people
// (HR EMP-001 Maria Santos vs login EMP-001 Mia Santos). The login list keeps its IDs;
// HR's sample employees get new canonical IDs starting here.
export const hrEmployeeIdStart = 101;

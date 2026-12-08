import { productCatalog, productCategories } from './product-catalog.js';
import { legacyRecipes } from './legacy-recipe-fixture.js';

export const recipeWorkflowKey='pan-de-gaianna.operations.recipe-workflow.v1';
export const sampleRecipeCategories=productCategories.filter(item=>item.id!=='beverages');
export const recipeSources={
  star:'https://www.youtube.com/watch?v=Hp3ZMt6lBJk',
  enriched:'https://www.kingarthurbaking.com/recipes/japanese-milk-bread-rolls-recipe',
  crinkles:'https://www.foxyfolksy.com/chocolate-crinkle-cookies/',
  polvoron:'https://www.foxyfolksy.com/polvoron/',
  ensaymada:'https://www.foxyfolksy.com/wp-content/uploads/2017/04/Foxy-Folksy-Recipe-Cards-Vol.1.pdf',
  banana:'https://panlasangpinoy.com/moist-banana-bread-recipe/',
  torta:'https://www.kawalingpinoy.com/cebuana-torta-cake/',
  burikat:'https://featrmedia.com/classic-filipino-bread-recipes-kababayan-pan-de-regla-binangkal/',
  loaf:'https://www.kingarthurbaking.com/recipes/classic-sandwich-bread-recipe',
  pudding:'https://www.kawalingpinoyrecipe.com/desserts/bread_pudding_cinnamon.htm',
};
const lines=values=>Object.entries(values).map(([name,quantity])=>({name,quantity,unit:name==='Eggs'?'pcs':'g'}));
const dough={ 'Bread flour':1000,Milk:500,Sugar:160,Butter:180,'Instant yeast':20,Salt:16,Eggs:2 };
const baseInstructions={mixing:'Mix the weighed ingredients and develop the dough before portioning.',proofing:'Check the dough expansion before baking; use the Manager-approved method.',bakingTemperature:'175 °C (mock)',bakingDuration:'18–25 minutes (mock)',finishing:'Cool before packing. Follow the approved portion size.'};
// Published references inform ingredient families. Quantities, portion sizes and
// yields below are rounded UI mock proposals, not commercially validated formulas.
const proposals={
  'Crinkles':{yield:30,source:'crinkles',values:{'All-purpose flour':310,Sugar:300,'Vegetable oil':110,Eggs:4,'Cocoa powder':85,'Baking powder':8,Salt:3,'Powdered sugar':60,'Vanilla extract':8},instructions:{mixing:'Combine the dry and wet mixtures; chill the dough before portioning.',proofing:'No yeast proofing. Chill before shaping.',bakingTemperature:'175 °C',bakingDuration:'10–12 minutes',finishing:'Allow the cookies to set before transferring and packing.'}},
  'Donut':{yield:24,source:'enriched',values:{...dough,'Vegetable oil':250},instructions:{...baseInstructions,proofing:'Proof the shaped rings before frying.',bakingTemperature:'Frying: 170 °C (mock)',bakingDuration:'3–4 minutes per side (mock)',finishing:'Drain and cool before applying the finish.'}},
  'Polvoron':{yield:40,source:'polvoron',values:{'All-purpose flour':360,'Milk powder':250,Sugar:200,Butter:200},instructions:{mixing:'Toast flour, then combine with the other ingredients.',proofing:'No proofing required.',bakingTemperature:'Stovetop preparation; no oven bake',bakingDuration:'Toast flour about 15 minutes; mock portioning yield.',finishing:'Press into equal portions and wrap after cooling.'}},
  'Shakoy':{yield:24,source:'enriched',values:{...dough,'Vegetable oil':250},instructions:{...baseInstructions,mixing:'Prepare the dough and shape equal portions into twists.',bakingTemperature:'Frying: 170 °C (mock)',bakingDuration:'3–4 minutes per side (mock)',finishing:'Drain, then finish with the allocated sugar.'}},
  'Pan burikat':{yield:24,source:'burikat',values:{...dough,'Reusable day-old bread':300,'Food coloring':2},instructions:{...baseInstructions,mixing:'Prepare a bread-based filling separately and enclose it in the dough.',finishing:'Use only Inventory-approved reusable bread. Inventory tracks its age and eligibility.'}},
  'Choco german':{yield:8,unit:'packs',packSize:3,source:'enriched',values:{...dough,'Cocoa powder':80},note:'Proposed chocolate-filled milk-dough adaptation. Mock pack: 3 rolls. Confirm the local product and pack count.'},
  'Kingroll':{yield:8,unit:'packs',packSize:3,source:'enriched',values:dough,note:'Proposed enriched-roll base. Mock pack: 3 rolls. Local Kingroll formula and pack count require Manager confirmation.'},
  'Papaya':{yield:24,source:'enriched',values:dough,note:'Local product name is ambiguous. This is a proposed shaped milk-roll base; papaya fruit is not assumed.'},
  'Raisin bread':{yield:24,source:'enriched',values:{...dough,Raisins:200}},
  'Banana cake (slice)':{yield:12,unit:'slices',source:'banana',values:{'All-purpose flour':250,'Mashed banana':450,Sugar:200,Butter:115,Eggs:2,'Baking soda':5,Salt:3,'Vanilla extract':5},instructions:{...baseInstructions,proofing:'No yeast proofing. Mix without overworking.',bakingTemperature:'175 °C (mock)',bakingDuration:'50–60 minutes (mock)',finishing:'Cool, then divide one mock cake into 12 slices.'}},
  'Banana cake (whole)':{yield:1,unit:'cakes',source:'banana',values:{'All-purpose flour':250,'Mashed banana':450,Sugar:200,Butter:115,Eggs:2,'Baking soda':5,Salt:3,'Vanilla extract':5},instructions:{...baseInstructions,proofing:'No yeast proofing.',bakingTemperature:'175 °C (mock)',bakingDuration:'50–60 minutes (mock)',finishing:'Cool and pack as one whole cake; do not also post 12 slices from the same batch.'}},
  'Torta':{yield:12,source:'torta',values:{'All-purpose flour':300,Sugar:260,Milk:180,Butter:100,Eggs:8,'Baking powder':12,Salt:3},instructions:{...baseInstructions,proofing:'Baking-powder mock version; no yeast proof.',bakingTemperature:'175 °C (mock)',bakingDuration:'20–25 minutes (mock)',finishing:'Cool in the molds before packing.'}},
  'Cinamon':{yield:24,source:'enriched',values:{...dough,'Ground cinnamon':12,'Brown sugar':120},note:'Pricelist spelling retained. Proposed cinnamon-roll adaptation; confirm shape and finish.'},
  'Pan de leche':{yield:24,source:'enriched',values:{...dough,'Milk powder':45},note:'Milk-roll mock formula. Production is in pieces; selling piece/pack conversion requires Manager confirmation.'},
  'Sliced bread':{yield:2,unit:'loaves',source:'loaf',values:{'Bread flour':720,Milk:230,Water:230,Butter:58,Sugar:50,'Instant yeast':14,Salt:14},instructions:{...baseInstructions,proofing:'Proof in loaf tins before baking.',bakingTemperature:'175 °C (mock)',bakingDuration:'30–35 minutes (mock)',finishing:'Cool fully before slicing; output is counted in loaves.'}},
  'Pudding bread':{yield:12,source:'pudding',values:{'Reusable day-old bread':300,Milk:480,Sugar:100,Butter:42,Eggs:2,'Vanilla extract':5,'Ground cinnamon':1,Salt:1},instructions:{mixing:'Soak the Inventory-approved reusable bread in the measured mixture.',proofing:'No yeast proofing.',bakingTemperature:'175 °C (reference rounded)',bakingDuration:'About 60 minutes; validate the production pan and portion size.',finishing:'Cool and portion. Inventory owns age, eligibility and reusable-stock tracking.'},note:'Mock yield: 12 small portions, adapted from a 6-serving reference. Sales demand or a Manager target initiates production; age alone never creates a batch.'},
};
const coreNames=['Star bread','Choco lanay','Ensaymada'];
// Demo fixture: every seed recipe starts approved except these two, kept as drafts to demonstrate submit → Manager approval.
export const demoDraftRecipeNames=Object.freeze(['Crinkles','Pudding bread']);
export const recipeTemplates=productCatalog.filter(product=>product.manufactured).map(product=>{
  const core=coreNames.indexOf(product.name),proposal=proposals[product.name];
  const legacy=core>=0?structuredClone(legacyRecipes[core]):null;
  const reference=core>=0?`RCP-00${core+1}`:`RCP-${String(4+Object.keys(proposals).indexOf(product.name)).padStart(3,'0')}`;
  const sourceKey=core===0?'star':core===1?'enriched':core===2?'ensaymada':proposal.source;
  return {reference,productId:product.id,productName:product.name,name:product.name,categoryId:product.categoryId,
    status:demoDraftRecipeNames.includes(product.name)?'Draft':'Approved',revision:1,yieldQuantity:legacy?.yieldQuantity||proposal.yield,yieldUnit:proposal?.unit||'pcs',
    ingredients:legacy?.ingredients||lines(proposal.values),instructions:legacy?.instructions||{...baseInstructions,...proposal.instructions},
    sourceUrl:recipeSources[sourceKey],sourceNote:proposal?.note||'Reference-based mock adaptation; quantities and yield require bakery validation.',
    packSize:proposal?.packSize||null,isMockFormula:true};
});
// Seed approvals are demonstration fixtures, not a user approval.
for(const recipe of recipeTemplates){
  if(recipe.reference==='RCP-001'){recipe.ingredients=recipe.ingredients.filter(item=>item.name!=='Breadcrumbs');recipe.ingredients.push({name:'Milk powder',quantity:0.5,unit:'kg'});recipe.instructions={...baseInstructions,mixing:'Prepare the milk dough and shape a scored star crown.',bakingTemperature:'180 °C (reference)',bakingDuration:'17–20 minutes (reference)'};}
  if(recipe.reference==='RCP-002'){
    recipe.ingredients=recipe.ingredients.filter(item=>item.name!=='Breadcrumbs');recipe.ingredients.push({name:'Cocoa powder',quantity:0.5,unit:'kg'});
    recipe.instructions={...baseInstructions,mixing:'Prepare the dough and enclose the chocolate filling.',finishing:'Cool before handling the filling. Local Choco lanay shape and formula need confirmation.'};
  }
}

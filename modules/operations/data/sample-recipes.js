import { recipeTemplates, recipeWorkflowKey } from './recipe-seeds.js';
export { sampleRecipeCategories } from './recipe-seeds.js';
// Only approved formulas reach production calculations. Drafts stay in Recipes.
export function getApprovedRecipes(){
  const raw=globalThis.localStorage?.getItem(recipeWorkflowKey);let approved={};
  if(raw){try{approved=JSON.parse(raw).approved||{};}catch{/* Recipe UI reports corrupt storage. */}}
  return [...recipeTemplates.filter(item=>item.status==='Approved').map(item=>approved[item.reference]||item),...Object.values(approved).filter(item=>!recipeTemplates.some(seed=>seed.reference===item.reference&&seed.status==='Approved'))];
}
export const sampleRecipes=getApprovedRecipes();

import { recipeTemplates } from './recipe-seeds.js';

// Historical result for the existing completed batch. Its Inventory receipt is
// already reflected in the supplied net sellable-stock snapshot; never add it twice.
const recipe=recipeTemplates.find(item=>item.reference==='RCP-001');
export function createResultSeed() {
  return {
    'PRO-001':{
      reference:'RES-001',orderReference:'PRO-001',actual:490,accepted:480,defective:10,
      defectReason:'Overbaked crust on ten pieces.',
      materials:recipe.ingredients.map(ingredient=>({
        ingredientKey:`${ingredient.name}|${ingredient.unit}`,
        consumed:ingredient.name==='Bread flour'?14.8:ingredient.quantity,
        waste:ingredient.name==='Bread flour'?0.2:0,
        wasteReason:ingredient.name==='Bread flour'?'Spillage during weighing.':'',
      })),
      transfer:{reference:'FGT-001',quantity:480,status:'Received',receipt:{reference:'IGR-001',quantity:480}},
      finalized:true,
    },
  };
}

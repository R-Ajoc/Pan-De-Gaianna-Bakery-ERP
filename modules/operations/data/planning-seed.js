import { sampleProductionDate as today, sampleNextProductionDate as tomorrow } from './sample-scenario.js';
import { recipeTemplates } from './recipe-seeds.js';
import { sampleRecipes } from './sample-recipes.js';
import { ingredientKey } from './planning-model.js';

export function createPlanningSeed() {
  const quantities = {'Bread flour|kg':45,'Water|L':60,'Sugar|kg':10,'Instant yeast|g':1500,'Salt|g':2000,'Vegetable oil|mL':5000,'Breadcrumbs|kg':5,'Milk|L':20,'Butter|kg':1,'Brown sugar|kg':5,'Breadcrumbs|g':4000,'Sugar|g':2000,'Eggs|pcs':100,'Cheddar cheese|g':3000};
  const ingredients = [...new Map(recipeTemplates.flatMap(recipe=>recipe.ingredients).map(ingredient=>[ingredientKey(ingredient),ingredient])).values()];
  return {
    version:1, scenarioDate:today,
    finishedGoods:[{recipeReference:'RCP-001',quantity:100},{recipeReference:'RCP-002',quantity:30},{recipeReference:'RCP-003',quantity:20}],
    rawMaterials:ingredients.map(ingredient=>({ingredientKey:ingredientKey(ingredient),name:ingredient.name,unit:ingredient.unit,quantity:quantities[ingredientKey(ingredient)]??(ingredient.name==='Reusable day-old bread'?0:ingredient.quantity*10)})),
    demands:[
      {reference:'DEM-001',customer:'Walk-in sales replenishment',recipeReference:'RCP-001',quantity:900,unit:'pcs',requiredDate:today},
      {reference:'DEM-002',customer:'Morning counter orders',recipeReference:'RCP-001',quantity:450,unit:'pcs',requiredDate:today},
      {reference:'DEM-003',customer:'Reserved customer orders',recipeReference:'RCP-002',quantity:240,unit:'pcs',requiredDate:today},
      {reference:'DEM-004',customer:'Café order',recipeReference:'RCP-003',quantity:200,unit:'pcs',requiredDate:tomorrow},
      {reference:'DEM-005',customer:'School canteen order',recipeReference:'RCP-002',quantity:180,unit:'pcs',requiredDate:tomorrow},
    ],
    // Sales history covers the three core demo recipes only; other approved recipes have no history yet.
    salesHistory:sampleRecipes.filter(recipe=>['RCP-001','RCP-002','RCP-003'].includes(recipe.reference)).map((recipe,index)=>({date:new Date(Date.parse(`${today}T12:00:00Z`)-86400000).toISOString().slice(0,10),recipeReference:recipe.reference,quantity:[800,400,100][index],unit:'pcs'})),
    plans:[
      {reference:'PLN-001',date:today,startTime:'05:00',planningStatus:'Confirmed',executionLinked:true,materialsChecked:true,demandReferences:['DEM-001'],targets:[{recipeReference:'RCP-001',quantity:1000,recipeSnapshot:structuredClone(recipeTemplates.find(item=>item.reference==='RCP-001'))}]},
      {reference:'PLN-002',date:today,startTime:'08:00',planningStatus:'Confirmed',executionLinked:true,materialsChecked:true,demandReferences:['DEM-002','DEM-003'],targets:[{recipeReference:'RCP-001',quantity:500,recipeSnapshot:structuredClone(recipeTemplates.find(item=>item.reference==='RCP-001'))},{recipeReference:'RCP-002',quantity:240,recipeSnapshot:structuredClone(recipeTemplates.find(item=>item.reference==='RCP-002'))}],shortageRequest:{reference:'MSR-001',status:'Awaiting Manager review'}},
      {reference:'PLN-003',date:tomorrow,startTime:'07:00',planningStatus:'Draft',executionLinked:false,materialsChecked:false,demandReferences:[],targets:[{recipeReference:'RCP-003',quantity:120}]},
      {reference:'PLN-004',date:tomorrow,startTime:'10:00',planningStatus:'Draft',executionLinked:false,materialsChecked:true,demandReferences:[],targets:[{recipeReference:'RCP-002',quantity:480}]},
    ],
  };
}

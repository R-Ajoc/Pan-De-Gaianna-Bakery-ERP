import { recipeTemplates, recipeWorkflowKey } from './recipe-seeds.js';
import { productCatalog } from './product-catalog.js';
import { submitHandoff, readHandoffs } from './handoff-store.js';
import { assignedBranch } from './operations-context.js';

function load(){
  const raw=globalThis.localStorage?.getItem(recipeWorkflowKey);
  if(!raw)return {version:1,drafts:{},approved:{}};
  const data=JSON.parse(raw);if(data.version!==1||!data.drafts||!data.approved)throw new Error('Saved recipe revisions could not be read.');
  return data;
}
function save(data){if(!globalThis.localStorage)throw new Error('Browser storage unavailable. Recipe not saved.');globalThis.localStorage.setItem(recipeWorkflowKey,JSON.stringify(data));}
export function getRecipeWorkspace(){
  const data=load();
  const rows=[...recipeTemplates.map(seed=>data.drafts[seed.reference]||data.approved[seed.reference]||seed),...Object.values(data.drafts).filter(item=>!recipeTemplates.some(seed=>seed.reference===item.reference))];
  return rows.map(recipe=>{
    const sent=readHandoffs().findLast(item=>item.kind==='recipe-review'&&item.source===recipe.reference&&item.payload.recipe.revision===recipe.revision);
    return sent&&sent.reference!==recipe.reviewedSubmission?{...recipe,status:'Awaiting Manager approval',submissionReference:sent.reference}:recipe;
  });
}
export function validateRecipe(recipe){
  if(!productCatalog.some(item=>item.id===recipe.productId&&item.manufactured))throw new Error('Select a bakery product. Beverages do not have production recipes.');
  if(!recipe.name?.trim()||recipe.name.length>120)throw new Error('Enter a recipe name of up to 120 characters.');
  if(!Number.isSafeInteger(recipe.yieldQuantity)||recipe.yieldQuantity<1||recipe.yieldQuantity>1000000)throw new Error('Enter a whole batch yield from 1 to 1,000,000.');
  if(!['pcs','packs','slices','loaves','cakes'].includes(recipe.yieldUnit))throw new Error('Select an output unit.');
  if(!recipe.ingredients?.length)throw new Error('Add at least one ingredient.');
  const keys=new Set();
  for(const line of recipe.ingredients){
    const key=`${line.name?.trim().toLowerCase()}|${line.unit}`;
    if(!line.name?.trim()||line.name.length>80||!Number.isFinite(line.quantity)||line.quantity<=0||!['g','kg','mL','L','pcs'].includes(line.unit))throw new Error('Every ingredient needs a name, positive quantity and unit.');
    if(keys.has(key))throw new Error('Each ingredient and unit must appear once.');keys.add(key);
  }
  if(!recipe.instructions?.mixing?.trim())throw new Error('Enter the preparation method.');
  if(Object.values(recipe.instructions).some(value=>String(value).length>2000))throw new Error('Keep each method field within 2,000 characters.');
}
export function saveRecipeDraft(reference,input){
  const data=load(),existing=getRecipeWorkspace().find(item=>item.reference===reference);
  if(existing?.status==='Awaiting Manager approval')throw new Error('The submitted revision is locked until Manager review.');
  validateRecipe(input);
  const product=productCatalog.find(item=>item.id===input.productId);
  if(!existing&&getRecipeWorkspace().some(item=>item.productId===product.id&&item.name.toLowerCase()===input.name.trim().toLowerCase()))throw new Error('This product already has a recipe. Open it and choose Edit recipe.');
  const number=Math.max(0,...getRecipeWorkspace().map(item=>Number(item.reference.slice(4))||0))+1;
  const id=reference||`RCP-${String(number).padStart(3,'0')}`;
  const published=data.approved[id]||recipeTemplates.find(item=>item.reference===id&&item.status==='Approved');
  const draft={...existing,...structuredClone(input),reference:id,productName:product.name,categoryId:product.categoryId,
    status:'Draft',revision:Math.max(existing?.revision||0,published?.revision||0)+(existing?.status==='Draft'?0:1),savedAt:new Date().toISOString()};
  draft.name=draft.name.trim();draft.ingredients=draft.ingredients.map(line=>({...line,name:line.name.trim()}));
  data.drafts[id]=draft;save(data);return id;
}
export function submitRecipeForReview(reference){
  const data=load(),recipe=getRecipeWorkspace().find(item=>item.reference===reference);
  if(!recipe)throw new Error('Recipe not found.');
  if(recipe.status==='Awaiting Manager approval')return readHandoffs().find(item=>item.kind==='recipe-review'&&item.source===reference&&item.payload.recipe.revision===recipe.revision);
  if(!['Draft','Rejected'].includes(recipe.status))throw new Error('Save a recipe draft before submitting.');
  validateRecipe(recipe);
  const request=submitHandoff('recipe-review',reference,'Manager',{branchId:assignedBranch.id,recipe:structuredClone(recipe)});
  data.drafts[reference]={...recipe,status:'Awaiting Manager approval',submissionReference:request.reference};save(data);return request;
}
export function reviewRecipeSubmission(reference,decision,reason=''){
  if(!['Approved','Rejected'].includes(decision))throw new Error('Choose Approve or Reject.');
  if(decision==='Rejected'&&!reason.trim())throw new Error('Enter a reason so the Baker can revise the recipe.');
  const request=readHandoffs().find(item=>item.reference===reference&&item.kind==='recipe-review'&&item.destination==='Manager');
  if(!request||request.payload.branchId!==assignedBranch.id)throw new Error('Recipe submission not found for this branch.');
  const data=load(),recipe=data.drafts[request.source]||data.approved[request.source]||recipeTemplates.find(item=>item.reference===request.source);
  if(!recipe||recipe.revision!==request.payload.recipe.revision)throw new Error('A newer revision exists; review its submission.');
  if(recipe.reviewedSubmission===reference)return;
  validateRecipe(request.payload.recipe);
  const reviewed={...request.payload.recipe,status:decision,reviewedAt:new Date().toISOString(),reviewReason:reason.trim(),reviewedSubmission:reference};
  if(decision==='Approved'){data.approved[request.source]=reviewed;delete data.drafts[request.source];}
  else data.drafts[request.source]=reviewed;
  save(data);
}

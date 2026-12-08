import test from 'node:test';
import assert from 'node:assert/strict';
import { productCatalog } from '../product-catalog.js';
import { recipeTemplates, recipeWorkflowKey } from '../recipe-seeds.js';
import { getApprovedRecipes } from '../sample-recipes.js';
import { getRecipeWorkspace, saveRecipeDraft, submitRecipeForReview, reviewRecipeSubmission } from '../recipe-workflow.js';
import { readHandoffs } from '../handoff-store.js';

test('pricelist manufacturing catalog includes packaging variants and Pudding but excludes purchased drinks from recipes',()=>{
  assert.equal(productCatalog.length,21);assert.equal(recipeTemplates.length,19);
  assert.equal(new Set(recipeTemplates.map(item=>item.reference)).size,19);
  assert.equal(new Set(recipeTemplates.map(item=>item.productId)).size,19);
  assert.equal(recipeTemplates.some(item=>['Softdrinks','Water bottle'].includes(item.productName)),false);
  assert.equal(recipeTemplates.filter(item=>item.productName.startsWith('Banana cake')).length,2);
  const pudding=recipeTemplates.find(item=>item.productName==='Pudding bread');
  // Demo fixture: all seed recipes are approved except two drafts kept for the approval demo.
  assert.deepEqual(recipeTemplates.filter(item=>item.status==='Draft').map(item=>item.productName).sort(),['Crinkles','Pudding bread']);
  assert.equal(getApprovedRecipes().length,17);
  assert.equal(pudding.status,'Draft');assert(pudding.ingredients.some(item=>item.name==='Reusable day-old bread'));
});

test('Baker drafts stay out of production until Manager approval; rejection, retry and formula snapshots are safe',async()=>{
  const saved=new Map();globalThis.localStorage={getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value)};
  try{
    const {getProductionOrders}=await import('../production-orders-store.js');
    const original=getProductionOrders().find(item=>item.reference==='PRO-003');
    const draft=structuredClone(recipeTemplates.find(item=>item.reference==='RCP-001'));
    draft.yieldQuantity=250;draft.ingredients[0].quantity=7.5;
    saveRecipeDraft(draft.reference,draft);
    assert.equal(getApprovedRecipes().find(item=>item.reference===draft.reference).yieldQuantity,500);
    const request=submitRecipeForReview(draft.reference);
    assert.equal(request.destination,'Manager');assert.equal(submitRecipeForReview(draft.reference).reference,request.reference);
    assert.throws(()=>saveRecipeDraft(draft.reference,draft),/locked/);
    assert.throws(()=>reviewRecipeSubmission(request.reference,'Rejected'),/reason/);
    reviewRecipeSubmission(request.reference,'Rejected','Revise the proposed portion size.');
    assert.equal(getRecipeWorkspace().find(item=>item.reference===draft.reference).status,'Rejected');
    saveRecipeDraft(draft.reference,draft);const second=submitRecipeForReview(draft.reference);
    assert.notEqual(second.reference,request.reference);
    reviewRecipeSubmission(second.reference,'Approved');reviewRecipeSubmission(second.reference,'Approved');
    assert.equal(getApprovedRecipes().find(item=>item.reference===draft.reference).yieldQuantity,250);
    assert.equal(getProductionOrders().find(item=>item.reference==='PRO-003').quantity,original.quantity);
    const {getPlanningSnapshot}=await import('../planning-store.js');
    assert.equal(getPlanningSnapshot().plans.find(item=>item.reference==='PLN-001').targets[0].batches,2);
    assert.equal(getProductionOrders().find(item=>item.reference==='PRO-003').materials[0].required,original.materials[0].required);
    const pudding=structuredClone(recipeTemplates.find(item=>item.productName==='Pudding bread'));
    const puddingRequest=submitRecipeForReview(pudding.reference);
    assert.equal(getApprovedRecipes().some(item=>item.reference===pudding.reference),false);
    reviewRecipeSubmission(puddingRequest.reference,'Approved');
    assert(getApprovedRecipes().some(item=>item.reference===pudding.reference));
    // A saved outbox request must lock a draft even if its status write fails.
    const candidate=getRecipeWorkspace().find(item=>item.productName==='Crinkles');
    globalThis.localStorage.setItem=(key,value)=>{if(key===recipeWorkflowKey)throw new Error('Full');saved.set(key,value);};
    assert.throws(()=>submitRecipeForReview(candidate.reference),/Full/);
    assert.equal(getRecipeWorkspace().find(item=>item.reference===candidate.reference).status,'Awaiting Manager approval');
    assert.throws(()=>saveRecipeDraft(candidate.reference,candidate),/locked/);
    assert.equal(readHandoffs().some(item=>item.destination==='Finance'),false);
  }finally{delete globalThis.localStorage;}
});

test('creating a recipe creates its product only when the Manager approves it',async()=>{
  const saved=new Map();globalThis.localStorage={getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value)};
  try{
    const {getRecipeProducts}=await import('../recipe-workflow.js');
    const base=structuredClone(recipeTemplates.find(item=>item.reference==='RCP-001'));
    const input={name:'  Ube pandesal ',yieldQuantity:24,yieldUnit:'pcs',ingredients:base.ingredients,instructions:base.instructions};
    // Names are unique across recipes and existing products, ignoring case and spaces.
    assert.throws(()=>saveRecipeDraft(undefined,{...input,name:'star BREAD'}),/already exists/);
    assert.throws(()=>saveRecipeDraft(undefined,{...input,name:'Softdrinks'}),/already exists/);
    const reference=saveRecipeDraft(undefined,input);
    let recipe=getRecipeWorkspace().find(item=>item.reference===reference);
    assert.equal(recipe.name,'Ube pandesal');assert.equal(recipe.productName,'Ube pandesal');
    assert.equal(recipe.productId,undefined,'No product exists while the recipe is a draft');
    assert.equal(recipe.categoryId,'additional');
    assert.throws(()=>saveRecipeDraft(undefined,{...input,name:'UBE PANDESAL'}),/already exists/);
    // Editing keeps the name: it is the product name.
    saveRecipeDraft(reference,{...recipe,name:'Renamed',yieldQuantity:30});
    recipe=getRecipeWorkspace().find(item=>item.reference===reference);
    assert.equal(recipe.name,'Ube pandesal');assert.equal(recipe.yieldQuantity,30);
    // Rejection creates nothing.
    const first=submitRecipeForReview(reference);
    reviewRecipeSubmission(first.reference,'Rejected','Confirm the ube quantity.');
    assert.equal(getRecipeProducts().some(item=>item.name==='Ube pandesal'),false);
    assert.equal(readHandoffs().some(item=>item.kind==='new-product'),false);
    // Approval creates the product, links it and notifies Inventory once.
    saveRecipeDraft(reference,recipe);
    const second=submitRecipeForReview(reference);
    assert.equal(getApprovedRecipes().some(item=>item.reference===reference),false);
    reviewRecipeSubmission(second.reference,'Approved');reviewRecipeSubmission(second.reference,'Approved');
    const approved=getApprovedRecipes().find(item=>item.reference===reference);
    assert.equal(approved.productId,'PRDCT-022');assert.equal(approved.productName,'Ube pandesal');
    const product=getRecipeProducts().find(item=>item.id==='PRDCT-022');
    assert.equal(product.name,'Ube pandesal');assert.equal(product.manufactured,true);
    const requests=readHandoffs().filter(item=>item.kind==='new-product');
    assert.equal(requests.length,1);assert.equal(requests[0].destination,'Inventory');
    assert.equal(requests[0].payload.product.id,'PRDCT-022');assert.equal(requests[0].payload.recipeReference,reference);
    assert.equal(approved.productRequest,requests[0].reference);
    // Sent by the approving Manager, with the approval time, not by the Baker who wrote the recipe.
    assert.equal(requests[0].submittedBy,'Manager');
    assert.equal(requests[0].payload.approvedBy,'Manager');
    assert.equal(requests[0].payload.approvedAt,approved.reviewedAt);
    // The approved new recipe stays listed in Recipe Management, once.
    assert.equal(getRecipeWorkspace().filter(item=>item.reference===reference).length,1);
    assert.equal(getRecipeWorkspace().find(item=>item.reference===reference).status,'Approved');
    // Approving an existing recipe's revision links to its existing product and creates none.
    const existing=structuredClone(recipeTemplates.find(item=>item.reference==='RCP-002'));
    saveRecipeDraft(existing.reference,{...existing,yieldQuantity:existing.yieldQuantity+1});
    reviewRecipeSubmission(submitRecipeForReview(existing.reference).reference,'Approved');
    assert.equal(getApprovedRecipes().find(item=>item.reference==='RCP-002').productId,existing.productId);
    assert.equal(readHandoffs().filter(item=>item.kind==='new-product').length,1);
  }finally{delete globalThis.localStorage;}
});

test('a failed save after approval does not send Inventory a second new-product request',async()=>{
  const saved=new Map();globalThis.localStorage={getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value)};
  try{
    const base=structuredClone(recipeTemplates.find(item=>item.reference==='RCP-001'));
    const reference=saveRecipeDraft(undefined,{name:'Pandan roll',yieldQuantity:12,yieldUnit:'pcs',ingredients:base.ingredients,instructions:base.instructions});
    const request=submitRecipeForReview(reference);
    const setItem=globalThis.localStorage.setItem;
    globalThis.localStorage.setItem=(key,value)=>{if(key===recipeWorkflowKey)throw new Error('Full');setItem(key,value);};
    assert.throws(()=>reviewRecipeSubmission(request.reference,'Approved'),/Full/);
    globalThis.localStorage.setItem=setItem;
    reviewRecipeSubmission(request.reference,'Approved');
    const requests=readHandoffs().filter(item=>item.kind==='new-product');
    assert.equal(requests.length,1);
    assert.equal(getApprovedRecipes().find(item=>item.reference===reference).productRequest,requests[0].reference);
  }finally{delete globalThis.localStorage;}
});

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

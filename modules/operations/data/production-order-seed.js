import { recipeTemplates } from './recipe-seeds.js';
// One order per standard recipe batch in this prototype. IDs are assigned by
// the upstream order-creation process, never by the Baker interface.
export const productionOrderSeeds = [
  { reference:'PRO-001', batchReference:'PRD-001', planReference:'PLN-001', recipeReference:'RCP-001', status:'Completed', authorized:true, issuanceReference:'ISS-001', materialRequestReference:'MIR-001', materialsIssued:true, receiptAcknowledged:true, stage:'Batch finished' },
  { reference:'PRO-002', batchReference:'PRD-002', planReference:'PLN-001', recipeReference:'RCP-001', status:'In progress', authorized:true, issuanceReference:'ISS-002', materialRequestReference:'MIR-002', materialsIssued:true, receiptAcknowledged:true, stage:'Baking' },
  { reference:'PRO-003', batchReference:'PRD-003', planReference:'PLN-002', recipeReference:'RCP-001', status:'On hold', authorized:true, materialsIssued:false, receiptAcknowledged:false, stage:'Awaiting materials' },
  { reference:'PRO-004', batchReference:'PRD-004', planReference:'PLN-002', recipeReference:'RCP-002', status:'On hold', authorized:true, materialsIssued:false, receiptAcknowledged:false, stage:'Awaiting materials' },
].map(order=>({...order,recipeSnapshot:structuredClone(recipeTemplates.find(recipe=>recipe.reference===order.recipeReference))}));

// Includes Manager-released batches and mock Inventory receiver events.
import { sampleRecipes } from './sample-recipes.js';
import { productionOrderSeeds } from './production-order-seed.js';

export function buildProductionOrders(plans, changes={}, released=[], receiver={issues:{}, decisions:{}}) {
  return [...productionOrderSeeds, ...released].map(seed=>{
    const plan=plans.find(item=>item.reference===seed.planReference);
    const recipe=seed.recipeSnapshot||sampleRecipes.find(item=>item.reference===seed.recipeReference);
    if(!plan||plan.planningStatus!=='Confirmed'||!recipe||!plan.targets.some(target=>target.recipeReference===recipe.reference)) throw new Error(`Order ${seed.reference} requires a confirmed plan and valid recipe.`);
    const change=changes[seed.reference]||{};
    const issue=receiver.issues[seed.reference];
    const decision=receiver.decisions[seed.reference];
    const status=decision?.status==='Approved'?'Cancelled':change.started?'In progress':issue?'Ready':seed.status;
    return { ...seed, status, stage:status==='Cancelled'?'Cancelled':change.started?'Production in progress':issue?'Awaiting receipt acknowledgement':seed.stage,
      issuanceReference:issue?.reference||seed.issuanceReference,
      date:plan.date,startTime:plan.startTime,planningStatus:plan.planningStatus,
      product:recipe.productName,recipeName:recipe.name,quantity:recipe.yieldQuantity,unit:recipe.yieldUnit,
      receiptAcknowledged:seed.receiptAcknowledged||!!change.receiptAcknowledged,
      materialRequest:seed.materialRequestReference?{reference:seed.materialRequestReference,status:'Issued',notes:''}:change.materialRequest,
      cancellationRequest:decision?.status==='Rejected'?undefined:change.cancellationRequest,
      cancellationDecision:decision,
      materials:recipe.ingredients.map(ingredient=>({name:ingredient.name,unit:ingredient.unit,required:ingredient.quantity,issued:(seed.materialsIssued||issue)?ingredient.quantity:0})),
      instructions:recipe.instructions,
    };
  });
}

export function startBlocker(order) {
  if(order.status==='Completed'||order.status==='Cancelled')return 'This order is closed.';
  if(order.status==='In progress')return 'Production has already started.';
  if(order.cancellationRequest)return 'A cancellation request is awaiting review.';
  if(order.planningStatus!=='Confirmed'||!order.authorized)return 'Order authorization is required.';
  if(order.automaticMaterials){
    if(!order.materials.length||order.materials.some(line=>!Number.isFinite(line.available)||line.required>line.available+1e-8))return 'Insufficient ingredients. Review the shortage before starting production.';
    if(order.status!=='Ready')return 'The order is not ready to start.';
    return '';
  }
  // Compatibility for historical issued orders. New orders use automatic deduction.
  if(!order.materials.length||order.materials.some(material=>material.issued<material.required))return 'Inventory must issue all required materials before production can start.';
  if(!order.receiptAcknowledged)return 'Acknowledge receipt of the issued materials first.';
  if(order.status!=='Ready')return 'The order must be released as Ready before production can start.';
  return '';
}

export function filterProductionOrders(orders,{query='',date='',status=''}={}) {
  const term=query.trim().toLocaleLowerCase('en-PH');
  return orders.filter(order=>(!date||order.date===date)&&(!status||order.status===status)
    &&[order.reference,order.batchReference,order.planReference,order.product].some(value=>value.toLocaleLowerCase('en-PH').includes(term)))
    .sort((a,b)=>b.date.localeCompare(a.date)||a.startTime.localeCompare(b.startTime)||a.reference.localeCompare(b.reference));
}

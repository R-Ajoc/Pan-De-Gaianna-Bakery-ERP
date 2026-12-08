import { sampleRecipes } from './sample-recipes.js';
import { productionOrderSeeds } from './production-order-seed.js';

export function buildProductionOrders(plans, changes={}) {
  return productionOrderSeeds.map(seed=>{
    const plan=plans.find(item=>item.reference===seed.planReference);
    const recipe=sampleRecipes.find(item=>item.reference===seed.recipeReference);
    if(!plan||plan.planningStatus!=='Confirmed'||!recipe||!plan.targets.some(target=>target.recipeReference===recipe.reference)) throw new Error(`Order ${seed.reference} requires a confirmed plan and valid recipe.`);
    const change=changes[seed.reference]||{};
    const status=change.started?'In progress':seed.status;
    return { ...seed, status, stage:change.started?'Mixing':seed.stage,
      date:plan.date,startTime:plan.startTime,planningStatus:plan.planningStatus,
      product:recipe.productName,recipeName:recipe.name,quantity:recipe.yieldQuantity,unit:recipe.yieldUnit,
      receiptAcknowledged:seed.receiptAcknowledged||!!change.receiptAcknowledged,
      materialRequest:seed.materialRequestReference?{reference:seed.materialRequestReference,status:'Issued',notes:''}:change.materialRequest,
      cancellationRequest:change.cancellationRequest,
      materials:recipe.ingredients.map(ingredient=>({name:ingredient.name,unit:ingredient.unit,required:ingredient.quantity,issued:seed.materialsIssued?ingredient.quantity:0})),
      instructions:recipe.instructions,
    };
  });
}

export function startBlocker(order) {
  if(order.status==='Completed'||order.status==='Cancelled')return 'This order is closed.';
  if(order.status==='In progress')return 'Production has already started.';
  if(order.cancellationRequest)return 'A cancellation request is awaiting review.';
  if(order.planningStatus!=='Confirmed'||!order.authorized)return 'Order authorization is required.';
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

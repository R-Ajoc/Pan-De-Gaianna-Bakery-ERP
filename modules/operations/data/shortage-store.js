import { getPlanningSnapshot, checkPlanMaterials } from './planning-store.js';
import { getProductionOrders } from './production-orders-store.js';
import { assignedBranch } from './operations-context.js';
import { readHandoffs, submitHandoff } from './handoff-store.js';
import { readReceiverState } from './mock-receiver-state.js';
import { integrationAvailable } from '../../../integration/services/id-map.js';

// Loaded lazily: the Purchasing side imports Operations modules, so a static import would be circular.
function notifyPurchasing(){
  if(!integrationAvailable())return;
  import('../../../integration/services/operations-handoffs.js').then(m=>m.syncShortagesToPurchasing()).catch(error=>console.warn('[integration] shortage not sent to Purchasing',error));
}

export function shortageRequests(planReference) {
  return readHandoffs().filter(item=>item.kind==='purchasing-shortage' && item.payload.plan===planReference && (!item.payload.branchId || item.payload.branchId===assignedBranch.id));
}
export function shortageRequestStatus(request) {
  const state=readReceiverState();
  if(state.replenishments[request.reference])return 'Replenishment received';
  const response=state.responses[request.reference];
  if(response?.decision==='Rejected')return 'Rejected by Purchasing';
  if(response?.decision==='Purchase arranged')return 'Awaiting Inventory delivery receipt';
  return 'Awaiting Purchasing';
}
export function activeShortageRequest(planReference) {
  return shortageRequests(planReference).findLast(request=>!['Replenishment received','Rejected by Purchasing'].includes(shortageRequestStatus(request)));
}
export function latestShortageRequest(planReference) {
  return shortageRequests(planReference).at(-1);
}
export function shortageDetails(planReference) {
  const plan=getPlanningSnapshot().plans.find(item=>item.reference===planReference);
  if(!plan || (plan.branchId && plan.branchId!==assignedBranch.id))throw new Error('Plan not found for the assigned branch.');
  if(plan.planningStatus==='Rejected')throw new Error('A rejected plan cannot request ingredients.');
  if(!plan.materialsChecked)throw new Error('Recheck availability before reporting a shortage.');
  return {plan,branch:assignedBranch,shortages:plan.materials.filter(line=>line.shortage>0).map(({name,unit,required,available,shortage,allocated=0})=>({name,unit,required:Number(Math.max(0,required-allocated).toFixed(6)),available:Number((available-allocated).toFixed(6)),shortage}))};
}
export function reportShortage(planReference) {
  const active=activeShortageRequest(planReference);
  if(active)return active;
  // Refresh from Inventory at submission time; displayed shortages may be stale.
  checkPlanMaterials(planReference);
  const {plan,branch,shortages}=shortageDetails(planReference);
  if(!shortages.length)throw new Error('Ingredients are sufficient. No purchase request is needed.');
  const orderReferences=getProductionOrders().filter(order=>order.planReference===planReference && !['Completed','Cancelled'].includes(order.status)).map(order=>order.reference);
  const request=submitHandoff('purchasing-shortage',planReference,'Purchasing',{
    branchId:branch.id,plan:planReference,date:plan.date,orderReferences,
    reportNumber:shortageRequests(planReference).length+1,shortages,
  });
  notifyPurchasing(); // Integration: the shortage appears in Purchasing → Requisitions alerts
  return request;
}

import { processBatch, readProcessedBatches } from './batch-inventory-adapter.js';
import { assignedBranch } from './operations-context.js';
// Includes Admin-released batches and mock Inventory receiver events.
import { readReceiverState } from './mock-receiver-state.js';
import { getPlanningSnapshot, getBranchInventory } from './planning-store.js';
import { buildProductionOrders, startBlocker } from './production-orders-model.js';
import { readResultRecords } from './production-results-state.js';

export const orderStorageKey='pan-de-gaianna.operations.orders.v1';
let changes;
export let orderStorageNotice='';
function load() {
  if(changes)return changes;
  try {
    const raw=globalThis.localStorage?.getItem(orderStorageKey);
    if(raw){const saved=JSON.parse(raw);if(saved.version!==1||!saved.orders||typeof saved.orders!=='object'||Array.isArray(saved.orders))throw new Error('Invalid data');changes=saved.orders;}
  } catch {orderStorageNotice='Saved order requests could not be read. Sample orders are shown.';}
  return changes||={};
}
export function getProductionOrders(){
  const results=readResultRecords();
  const receiver=readReceiverState();
  const inventory=getBranchInventory();
  return buildProductionOrders(getPlanningSnapshot().plans,structuredClone(load()),receiver.releases,receiver).filter(order=>!order.branchId||order.branchId===assignedBranch.id).map(order=>{
    const processed=inventory.batches[`${assignedBranch.id}|${order.reference}`];
    const allocated=inventory.allocations[order.reference]||[];
    order={...order,branchId:assignedBranch.id,automaticMaterials:true,
      deductionReference:processed?.reference||order.issuanceReference,
      startedAt:processed?.processedAt,
      receiptAcknowledged:processed?true:order.receiptAcknowledged,
      materials:order.materials.map(line=>{
        const owned=allocated.find(item=>item.name===line.name&&item.unit===line.unit)?.required||0;
        const balance=inventory.materials.find(item=>item.name===line.name&&item.unit===line.unit)?.quantity;
        return {...line,stockAvailable:balance,issued:processed?line.required:line.issued,available:balance==null?null:Number((balance+owned).toFixed(6))};
      })};
    if (!['Completed','Cancelled','In progress'].includes(order.status)) order.status=order.materials.length&&order.materials.every(line=>line.available!=null&&line.available+1e-8>=line.required)?'Ready':'On hold';
    if (processed && order.status!=='Cancelled' && order.status!=='Completed') order={...order,status:'In progress',stage:'Mixing'};
    else if (order.status==='Ready') order.stage='Ready to start';
    else if (order.status==='On hold') order.stage='Ingredient shortage';
    const result=results[order.reference];
    if(!result||order.status==='Cancelled')return order;
    if(result.finalized)return {...order,status:'Completed',stage:'Batch finished'};
    return {...order,stage:result.transfer?.receipt?'Awaiting finalization':result.transfer?.submittedAt?'Awaiting Inventory receipt':result.transfer?'Transfer prepared':result.accepted===0?'Awaiting finalization':'Output recorded'};
  });
}
function commit(next) {
  try {if(!globalThis.localStorage)throw new Error('Unavailable');globalThis.localStorage.setItem(orderStorageKey,JSON.stringify({version:1,orders:next}));}
  catch {throw new Error('Browser storage is unavailable. Changes were not saved.');}
  changes=next;return getProductionOrders();
}
function findOrder(reference){const order=getProductionOrders().find(item=>item.reference===reference);if(!order)throw new Error('Order not found.');return order;}
function changeOrder(reference,update){const next=structuredClone(load());next[reference]={...next[reference],...update};return commit(next);}
export function requestOrderMaterials(reference,notes='') {
  const order=findOrder(reference);
  if(['Completed','Cancelled'].includes(order.status))throw new Error('Closed orders cannot request materials.');
  if(order.materialRequest)return getProductionOrders();
  if(notes.trim().length>500)throw new Error('Keep the request note within 500 characters.');
  const number=Math.max(0,...getProductionOrders().map(item=>Number(item.materialRequest?.reference.split('-')[1])||0))+1;
  return changeOrder(reference,{materialRequest:{reference:`MIR-${String(number).padStart(3,'0')}`,status:'Pending Inventory handoff',notes:notes.trim()}});
}
export function acknowledgeOrderReceipt(reference) {
  const order=findOrder(reference);
  if(['Completed','Cancelled'].includes(order.status))throw new Error('This order is closed.');
  if(!order.materials.length||order.materials.some(material=>material.issued<material.required))throw new Error('Inventory issuance is incomplete.');
  return changeOrder(reference,{receiptAcknowledged:true});
}
export function startOrder(reference) {
  const order=findOrder(reference);
  if (['Completed','Cancelled'].includes(order.status)) throw new Error('This order is closed.');
  if (readProcessedBatches()[`${assignedBranch.id}|${reference}`]) return getProductionOrders();
  const blocker=startBlocker(order);if(blocker)throw new Error(blocker);
  processBatch(order,getBranchInventory);
  return getProductionOrders();
}
export function requestOrderCancellation(reference,reason) {
  const order=findOrder(reference);
  if(['Completed','Cancelled'].includes(order.status))throw new Error('Closed orders cannot be cancelled.');
  if(order.cancellationRequest)return getProductionOrders();
  if(reason.trim().length<5||reason.trim().length>500)throw new Error('Enter a cancellation reason between 5 and 500 characters.');
  return changeOrder(reference,{cancellationRequest:{status:'Awaiting Admin review',reason:reason.trim(),materialReturn:order.materials.some(material=>material.issued>0)?'Inventory return review required':'No issued materials to return'}});
}

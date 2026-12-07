import { getProductionOrders } from './production-orders-store.js';
import { readResultRecords, writeResultRecords } from './production-results-state.js';
import { validateResult, resultEditBlocker, finalizeBlocker } from './production-results-model.js';

function orderFor(reference){const order=getProductionOrders().find(item=>item.reference===reference);if(!order)throw new Error('Production order not found.');return order;}
export function getProductionResultSnapshot(){return {orders:getProductionOrders(),records:readResultRecords()};}
export function saveProductionResult(reference,draft) {
  const order=orderFor(reference), records=readResultRecords();
  const blocker=resultEditBlocker(order,records[reference]);if(blocker)throw new Error(blocker);
  validateResult(order,draft);
  const number=Math.max(0,...Object.values(records).map(record=>Number(record.reference.split('-')[1])||0))+1;
  records[reference]={reference:records[reference]?.reference||`RES-${String(number).padStart(3,'0')}`,orderReference:reference,
    actual:draft.actual,accepted:draft.accepted,defective:draft.defective,defectReason:draft.defective?draft.defectReason.trim():'',
    materials:draft.materials.map(line=>({...line,wasteReason:line.waste?line.wasteReason.trim():''})),finalized:false};
  writeResultRecords(records);return getProductionResultSnapshot();
}
export function prepareFinishedGoodsTransfer(reference) {
  const order=orderFor(reference),records=readResultRecords(),record=records[reference];
  if(!record)throw new Error('Save the result before preparing a transfer.');
  if(record.transfer)return getProductionResultSnapshot();
  const blocker=resultEditBlocker(order,record);if(blocker)throw new Error(blocker);
  validateResult(order,record);
  if(record.accepted===0)throw new Error('There are no accepted products to transfer.');
  const number=Math.max(0,...Object.values(records).map(item=>Number(item.transfer?.reference.split('-')[1])||0))+1;
  record.transfer={reference:`FGT-${String(number).padStart(3,'0')}`,quantity:record.accepted,status:'Pending Inventory handoff'};
  writeResultRecords(records);return getProductionResultSnapshot();
}
export function finalizeProductionResult(reference) {
  const order=orderFor(reference),records=readResultRecords(),record=records[reference];
  const blocker=finalizeBlocker(order,record);if(blocker)throw new Error(blocker);
  record.finalized=true;writeResultRecords(records);return getProductionResultSnapshot();
}

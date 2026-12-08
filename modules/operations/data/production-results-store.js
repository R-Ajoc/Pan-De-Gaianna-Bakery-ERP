import { readHandoffs, submitHandoff, submitHandoffs } from './handoff-store.js';
import { assignedBranch } from './operations-context.js';
import { getProductionOrders } from './production-orders-store.js';
import { readResultRecords, writeResultRecords } from './production-results-state.js';
import { validateResult, resultEditBlocker, finalizeBlocker, productionReportPayload, unusedMaterials } from './production-results-model.js';

function orderFor(reference){const order=getProductionOrders().find(item=>item.reference===reference);if(!order)throw new Error('Production order not found.');return order;}
export function getProductionResultSnapshot(){return {orders:getProductionOrders(),records:readResultRecords()};}
export function saveProductionResult(reference,draft) {
  const order=orderFor(reference), records=readResultRecords();
  const blocker=resultEditBlocker(order,records[reference]);if(blocker)throw new Error(blocker);
  validateResult(order,draft);
  const number=Math.max(0,...Object.values(records).map(record=>Number(record.reference.split('-')[1])||0))+1;
  records[reference]={reference:records[reference]?.reference||`RES-${String(number).padStart(3,'0')}`,orderReference:reference,revision:(records[reference]?.revision||0)+1,
    savedAt:new Date().toISOString(),actual:draft.actual,accepted:draft.accepted,defective:draft.defective,defectReason:draft.defective?draft.defectReason.trim():'',
    materials:draft.materials.map(line=>({...line,wasteReason:line.waste?line.wasteReason.trim():''})),finalized:false};
  writeResultRecords(records);return getProductionResultSnapshot();
}
export function prepareFinishedGoodsTransfer(reference) {
  const order=orderFor(reference),records=readResultRecords(),record=records[reference];
  if(!record)throw new Error('Save the result before preparing a transfer.');
  if(record.transfer)return getProductionResultSnapshot();
  const blocker=resultEditBlocker(order,{...record,inventoryReport:undefined});if(blocker)throw new Error(blocker);
  validateResult(order,record);
  if(record.accepted===0)throw new Error('There are no accepted products to transfer.');
  const number=Math.max(0,...Object.values(records).map(item=>Number(item.transfer?.reference.split('-')[1])||0))+1;
  record.transfer={reference:`FGT-${String(number).padStart(3,'0')}`,quantity:record.accepted,status:'Prepared'};
  writeResultRecords(records);return getProductionResultSnapshot();
}
export function finalizeProductionResult(reference) {
  const order=orderFor(reference),records=readResultRecords(),record=records[reference];
  if(!record?.finalized){
    const blocker=finalizeBlocker(order,record);if(blocker)throw new Error(blocker);
    record.finalized=true;record.finalizedAt=new Date().toISOString();writeResultRecords(records);
  }
  try { submitProductionRecordToFinance(reference); }
  catch { throw new Error('Production is completed, but the Finance submission was not saved. Open Results → Transfers & completion and retry Send to Finance.'); }
  return getProductionResultSnapshot();
}

export function financeSubmissionFor(record) {
  return record && readHandoffs().find(item=>item.kind==='production-record'&&item.source===record.reference&&(item.payload.revision||0)===(record.revision||0));
}

export function submitProductionRecordToFinance(reference) {
  const order=orderFor(reference),record=readResultRecords()[reference];
  if(!record?.finalized)throw new Error('Finalize production before submitting to Finance.');
  const existing=financeSubmissionFor(record);if(existing)return existing;
  return submitHandoff('production-record',record.reference,'Finance',{
    ...productionReportPayload(order,record),branchId:assignedBranch.id,resultReference:record.reference,
    productionDate:order.date,plannedQuantity:order.quantity,variance:record.actual-order.quantity,
    finalized:true,finalizedAt:record.finalizedAt||null,transfer:record.transfer,materialReturn:record.materialReturn,
  });
}

export function submitProductionReport(reference) {
  const order=orderFor(reference), record=readResultRecords()[reference];
  if (!record || record.finalized || order.status !== 'In progress') throw new Error('Save an active production result first.');
  validateResult(order,record);
  if (order.cancellationRequest) throw new Error('Cancellation review is pending.');
  submitHandoff('production-report',record.reference,'Inventory',productionReportPayload(order,record));
  return getProductionResultSnapshot();
}
export function submitFinishedGoods(reference) {
  const order=orderFor(reference), record=readResultRecords()[reference];
  if (!record?.transfer || !record.inventoryReport) throw new Error('Prepare the transfer and submit the production report first.');
  if (record.finalized || order.cancellationRequest) throw new Error('This batch cannot submit a transfer.');
  validateResult(order,record);
  submitHandoff('finished-goods',record.transfer.reference,'Inventory',{order:order.reference,batch:order.batchReference,product:order.product,quantity:record.accepted,unit:order.unit,revision:record.revision||0});
  return getProductionResultSnapshot();
}
export function submitUnusedReturn(reference) {
  const order=orderFor(reference), record=readResultRecords()[reference];
  if (!record?.inventoryReport || order.cancellationRequest) throw new Error('Submit the production report first.');
  const materials=unusedMaterials(order,record);
  if (!materials.length) throw new Error('No unused materials to return.');
  submitHandoff('unused-return',record.reference,'Inventory',{order:order.reference,revision:record.revision||0,materials});
  return getProductionResultSnapshot();
}

export function submitBatchResults(reference) {
  const order=orderFor(reference);
  let record=readResultRecords()[reference];
  if(!record||record.finalized||order.status!=='In progress'||order.cancellationRequest)throw new Error('Save results for an active batch without a pending cancellation first.');
  validateResult(order,record);
  if(record.accepted>0 && !record.transfer)prepareFinishedGoodsTransfer(reference);
  record=readResultRecords()[reference];
  const requests=[{kind:'production-report',source:record.reference,destination:'Inventory',payload:productionReportPayload(order,record)}];
  if(record.transfer?.receipt && record.transfer.receipt.quantity!==record.accepted)throw new Error('Review the partial Inventory receipt before submitting again.');
  if(record.accepted>0 && !record.transfer.receipt)requests.push({kind:'finished-goods',source:record.transfer.reference,destination:'Inventory',payload:{order:order.reference,batch:order.batchReference,product:order.product,quantity:record.accepted,unit:order.unit,revision:record.revision||0}});
  const materials=unusedMaterials(order,record);
  if(materials.length)requests.push({kind:'unused-return',source:record.reference,destination:'Inventory',payload:{order:order.reference,revision:record.revision||0,materials}});
  submitHandoffs(requests);
  return getProductionResultSnapshot();
}

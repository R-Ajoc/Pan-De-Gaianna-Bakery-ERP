export const resultMaterialKey=material=>`${material.name}|${material.unit}`;
const confirmedTransfer=record=>record.transfer?.status==='Received'&&record.transfer.quantity===record.accepted&&!!record.transfer.receipt?.reference&&record.transfer.receipt.quantity===record.accepted;

export function resultStatus(record) {
  if(!record)return 'Not recorded';
  if(record.finalized)return 'Completed';
  const settled=!record.revision || (record.inventoryReport?.receivedAt && (!record.inventoryReport.requiresReturn || record.materialReturn?.receivedAt));
  if(record.accepted===0 && settled)return 'Ready to finalize';
  if(confirmedTransfer(record) && settled)return 'Ready to finalize';
  return record.transfer?.status==='Received' || record.transfer?.submittedAt || record.inventoryReport?.submittedAt ? 'Awaiting Inventory' : record.transfer ? 'Transfer prepared' : 'Draft';
}
export function resultEditBlocker(order,record) {
  if(record?.finalized||order.status==='Completed')return 'This completed record is read-only.';
  if(order.status!=='In progress')return 'Production must be started before results can be recorded.';
  if(order.planningStatus!=='Confirmed'||!order.authorized)return 'A confirmed plan and authorized order are required.';
  if(order.cancellationRequest)return 'A cancellation request is awaiting review.';
  if(!order.materials.length||order.materials.some(material=>material.issued<material.required)||!order.receiptAcknowledged)return order.automaticMaterials?'Start production to record the ingredient deduction first.':'Complete material issuance and receipt acknowledgement first.';
  if(record?.transfer?.submittedAt||record?.transfer?.receipt)return record.transfer.status==='Received'?'Inventory has received the transfer. The recorded quantities are locked.':'The transfer is awaiting Inventory review. The submitted record is locked.';
  if(record?.inventoryReport?.submittedAt)return 'The production report is submitted. Recorded quantities are locked.';
  return '';
}
export function validateResult(order,draft) {
  for(const field of ['actual','accepted','defective'])if(!Number.isSafeInteger(draft[field])||draft[field]<0||draft[field]>1000000)throw new Error('Enter whole-piece output quantities from 0 to 1,000,000.');
  if(draft.accepted+draft.defective!==draft.actual)throw new Error('Accepted plus defective quantities must equal actual output.');
  if(draft.defective>0&&!draft.defectReason?.trim())throw new Error('Enter a reason for defective products.');
  if((draft.defectReason||'').length>500)throw new Error('Keep the defect reason within 500 characters.');
  if(!Array.isArray(draft.materials)||draft.materials.length!==order.materials.length)throw new Error('Record every issued ingredient.');
  if(new Set(draft.materials.map(row=>row.ingredientKey)).size!==draft.materials.length)throw new Error('Record each ingredient once.');
  for(const material of order.materials){
    const line=draft.materials.find(row=>row.ingredientKey===resultMaterialKey(material));
    if(!line||![line.consumed,line.waste].every(value=>Number.isFinite(value)&&value>=0))throw new Error(`Enter actual consumption and waste for ${material.name}.`);
    if(line.consumed+line.waste>material.issued+1e-8)throw new Error(`${material.name}: consumed plus wasted cannot exceed issued quantity.`);
    if(line.waste>0&&!line.wasteReason?.trim())throw new Error(`Enter a waste reason for ${material.name}.`);
    if((line.wasteReason||'').length>200)throw new Error('Keep each material waste reason within 200 characters.');
  }
  if(draft.actual>0&&!draft.materials.some(row=>row.consumed>0))throw new Error('Actual output requires recorded material consumption.');
}
export function finalizeBlocker(order,record) {
  if(!record)return 'Save the production result first.';
  if(record.finalized)return 'Production is already finalized.';
  if(order.status!=='In progress'||order.cancellationRequest)return 'An active order without pending cancellation is required.';
  if(order.planningStatus!=='Confirmed'||!order.authorized||!order.receiptAcknowledged||!order.materials.length||order.materials.some(material=>material.issued<material.required))return 'Order authorization and the recorded batch ingredient allocation are required.';
  try{validateResult(order,record);}catch(error){return error.message;}
  if(record.revision && !record.inventoryReport?.receivedAt)return 'Inventory must acknowledge the production consumption and waste report.';
  if(record.revision && unusedMaterials(order,record).length && !record.materialReturn?.receivedAt)return 'Inventory must confirm unused-material returns.';
  if(record.accepted>0&&!confirmedTransfer(record))return 'Inventory must confirm receipt of all accepted products before finalization.';
  return '';
}
export function listProductionResults(orders,records,{query='',date='',status=''}={}) {
  const term=query.trim().toLocaleLowerCase('en-PH');
  return orders.filter(order=>['In progress','Completed'].includes(order.status)||records[order.reference])
    .map(order=>({order,record:records[order.reference],status:resultStatus(records[order.reference])}))
    .filter(row=>(!date||row.order.date===date)&&(!status||row.status===status)&&[row.order.reference,row.order.batchReference,row.order.planReference,row.order.product,row.record?.reference||''].some(value=>value.toLocaleLowerCase('en-PH').includes(term)))
    .sort((a,b)=>b.order.date.localeCompare(a.order.date)||a.order.reference.localeCompare(b.order.reference));
}
export function resultTotals(rows) {
  return rows.filter(row=>row.record).reduce((total,{record})=>({actual:total.actual+record.actual,accepted:total.accepted+record.accepted,defective:total.defective+record.defective}),{actual:0,accepted:0,defective:0});
}
// Quote all CSV cells and neutralize spreadsheet formulas in text fields.
function csvCell(value){const text=typeof value==='number'?String(value):String(value??'').replace(/^([\s]*[=+@-])/,'\'$1');return `"${text.replaceAll('"','""')}"`;}
export function resultCsv(order,record) {
  const rows=[['Production record',record.reference],['Record status',resultStatus(record)],['Order',order.reference],['Batch',order.batchReference],['Plan',order.planReference],['Product',order.product],['Date',order.date],['Unit',order.unit],['Planned',order.quantity],['Actual',record.actual],['Accepted',record.accepted],['Defective',record.defective],['Variance',record.actual-order.quantity],['Defect reason',record.defectReason],['Transfer',record.transfer?.reference||'Not prepared'],['Inventory receipt',record.transfer?.receipt?.reference||'Not confirmed'],[],['Ingredient','Unit','Issued','Consumed','Wasted','Unused','Waste reason']];
  for(const material of order.materials){const line=record.materials.find(row=>row.ingredientKey===resultMaterialKey(material));rows.push([material.name,material.unit,material.issued,line.consumed,line.waste,Number((material.issued-line.consumed-line.waste).toFixed(6)),line.wasteReason]);}
  return '\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n');
}

export function unusedMaterials(order,record) {
  return order.materials.map(material => {const line=record.materials.find(item=>item.ingredientKey===resultMaterialKey(material)); return {name:material.name, unit:material.unit, quantity:Number((material.issued-line.consumed-line.waste).toFixed(6))};}).filter(item=>item.quantity>0);
}
export function productionReportPayload(order,record) {
  return {order:order.reference, batch:order.batchReference, plan:order.planReference, product:order.product, recipeReference:order.recipeReference,
    revision:record.revision||0, actual:record.actual, accepted:record.accepted, defective:record.defective, defectReason:record.defectReason,
    materials:order.materials.map(material=>{const line=record.materials.find(item=>item.ingredientKey===resultMaterialKey(material));return {name:material.name,unit:material.unit,issued:material.issued,consumed:line.consumed,wasted:line.waste,wasteReason:line.wasteReason,unused:Number((material.issued-line.consumed-line.waste).toFixed(6))};})};
}

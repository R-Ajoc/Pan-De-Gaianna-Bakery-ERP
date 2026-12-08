import { startBlocker } from './production-orders-model.js';
import { finalizeBlocker, unusedMaterials } from './production-results-model.js';

const latest=dates=>dates.filter(value=>value && Number.isFinite(Date.parse(value))).sort((a,b)=>Date.parse(b)-Date.parse(a))[0];

export function batchProgress(order, record) {
  const cancelled=order.status==='Cancelled', completed=Boolean(record?.finalized || order.status==='Completed');
  const started=Boolean(order.startedAt || ['In progress','Completed'].includes(order.status) || record);
  const returnsNeeded=Boolean(record && unusedMaterials(order,record).length);
  const goodsNeeded=Boolean(record?.accepted>0);
  const goodsReceived=!goodsNeeded || Boolean(record.transfer?.status==='Received' && record.transfer.quantity===record.accepted && record.transfer.receipt?.quantity===record.accepted && record.transfer.receipt?.reference);
  const reportReceived=Boolean(record?.inventoryReport?.receivedAt);
  const returnsReceived=!returnsNeeded || Boolean(record?.materialReturn?.receivedAt);
  const submitted=Boolean(record?.inventoryReport?.submittedAt && (!goodsNeeded || record.transfer?.submittedAt || goodsReceived) && (!returnsNeeded || record.materialReturn?.submittedAt));
  const confirmed=Boolean(record && (reportReceived || !record.revision) && goodsReceived && returnsReceived);
  const blocker=started?'':startBlocker(order);
  const steps=[
    {id:'ready',label:'Ready',done:started || !blocker,at:order.startedAt,detail:started?'Ingredients verified before production.':blocker || 'Ingredients available; start when work begins.'},
    {id:'started',label:'Started',done:started,at:order.startedAt},
    {id:'saved',label:'Results saved',done:Boolean(record),at:record?.savedAt},
    {id:'submitted',label:'Submitted',done:submitted,at:submitted?latest([record.inventoryReport.submittedAt,record.transfer?.submittedAt,record.materialReturn?.submittedAt]):undefined},
    {id:'confirmed',label:'Inventory confirmed',done:confirmed,at:confirmed?latest([record.inventoryReport?.receivedAt,record.transfer?.receipt?.receivedAt,record.materialReturn?.receivedAt]):undefined},
    {id:'completed',label:'Completed',done:completed,at:record?.finalizedAt},
  ];
  let current=false;
  for(const step of steps) {
    if(step.done) step.state='done';
    else if(completed) {step.state='historical';step.detail='Historical batch; this event was not timestamped.';}
    else if(cancelled) {step.state='not-required';step.detail='Batch cancelled.';}
    else if(!current) {step.state=(!started && blocker) || order.cancellationRequest?'blocked':'current';current=true;}
    else step.state='pending';
  }
  let stage,action;
  if(cancelled || completed) {
    stage=cancelled?'Cancelled':'Completed';action={type:'none',label:'',reason:cancelled?'This batch was cancelled.':'This batch is complete.'};
  } else if(order.cancellationRequest) {
    stage='Awaiting cancellation review';action={type:'none',label:'',reason:'Cancellation review is pending. Production record changes are paused.'};
  } else if(!started) {
    const short=!order.materials.length || order.materials.some(line=>!Number.isFinite(line.available) || line.available+1e-8<line.required);
    stage=blocker?(short?'Ingredient shortage':'Awaiting authorization'):'Ready to start';
    action=blocker?{type:short?'shortage':'overview',label:short?'Report shortage':'Review start checks',reason:blocker}:{type:'start',label:'Start production',reason:'Starting this batch automatically records its ingredient deduction.'};
  } else if(!record) {
    stage='Production in progress';action={type:'results',label:'Record results',section:'output',reason:'When baking and finishing are done, record output, quality, consumption and waste.'};
  } else if(!submitted) {
    stage=record.inventoryReport?'Submission incomplete':'Results saved';
    action={type:'results',label:record.inventoryReport?'Review submissions':'Review and submit results',section:'transfer',reason:'Review the saved quantities and submit the Inventory report and required transfer requests together.'};
  } else if(!confirmed) {
    const pending=[!reportReceived?'production report acknowledgement':null,!goodsReceived?'finished-goods receipt':null,!returnsReceived?'unused-material return':null].filter(Boolean);
    stage='Awaiting Inventory';action={type:'results',label:'View submissions',section:'transfer',reason:`Waiting for Inventory: ${pending.join(', ')}.`};
  } else {
    const finalBlocker=finalizeBlocker(order,record);
    stage=finalBlocker?'Completion needs review':'Ready to finalize';
    action=finalBlocker?{type:'results',label:'Review completion',section:'transfer',reason:finalBlocker}:{type:'finalize',label:'Finalize & submit to Finance',reason:'The results and Inventory confirmations are complete. Finalizing also submits the production record to Finance.'};
  }
  return {stage,steps,action,submitted,confirmed,returnsNeeded,goodsNeeded};
}

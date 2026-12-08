import { startBlocker } from './production-orders-model.js';
import { finalizeBlocker, unusedMaterials } from './production-results-model.js';

const stepTitles={
  ready:{done:'Checks passed',current:'Check ingredients',blocked:'Checks blocked',pending:'Ingredient checks'},
  started:{done:'Started',current:'Start batch',blocked:'Start on hold',pending:'Production'},
  saved:{done:'Results saved',current:'Record results',blocked:'Results on hold',pending:'Results'},
  submitted:{done:'Submitted',current:'Submit to Inventory',blocked:'Submission on hold',pending:'Submission'},
  confirmed:{done:'Inventory confirmed',current:'Awaiting Inventory',blocked:'Confirmation on hold',pending:'Inventory confirmation'},
  completed:{done:'Completed',current:'Finalize batch',blocked:'Completion on hold',pending:'Completion'},
};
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
    {id:'started',label:'Started',done:started,at:order.startedAt,by:order.startedBy},
    {id:'saved',label:'Results saved',done:Boolean(record),at:record?.savedAt,by:record?.savedBy},
    {id:'submitted',label:'Submitted',done:submitted,at:submitted?latest([record.inventoryReport.submittedAt,record.transfer?.submittedAt,record.materialReturn?.submittedAt]):undefined,by:submitted?(record.inventoryReport?.submittedBy||record.transfer?.submittedBy||record.materialReturn?.submittedBy):undefined},
    {id:'confirmed',label:'Inventory confirmed',done:confirmed,at:confirmed?latest([record.inventoryReport?.receivedAt,record.transfer?.receipt?.receivedAt,record.materialReturn?.receivedAt]):undefined},
    {id:'completed',label:'Completed',done:completed,at:record?.finalizedAt,by:record?.finalizedBy},
  ];
  // Inventory confirmations come from the Inventory department, not a named Operations user.
  if(confirmed && steps[4].at) steps[4].by='Inventory';
  let current=false;
  for(const step of steps) {
    if(step.done) step.state='done';
    else if(completed) {step.state='historical';step.detail='Historical batch; this event was not timestamped.';}
    else if(cancelled) {step.state='not-required';step.detail='Batch cancelled.';}
    else if(!current) {step.state=(!started && blocker) || order.cancellationRequest?'blocked':'current';current=true;}
    else step.state='pending';
  }
  // Done steps read as past events, the current step as the next action, pending steps as neutral nouns.
  for(const step of steps) {
    const titles=stepTitles[step.id];
    step.title=['done','historical'].includes(step.state)?titles.done:step.state==='current'?titles.current:step.state==='blocked'?titles.blocked:titles.pending;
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
    action=finalBlocker?{type:'results',label:'Review completion',section:'transfer',reason:finalBlocker}:{type:'finalize',label:'Finalize production',reason:'The results and required Inventory confirmations are complete.'};
  }
  return {stage,steps,action,submitted,confirmed,returnsNeeded,goodsNeeded};
}

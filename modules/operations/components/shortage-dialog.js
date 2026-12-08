import { checkPlanMaterials } from '../data/planning-store.js';
import { shortageDetails, reportShortage, activeShortageRequest, latestShortageRequest, shortageRequestStatus } from '../data/shortage-store.js';
import { readReceiverState } from '../data/mock-receiver-state.js';
import { formatQuantity } from '../recipes/recipe-list.js';

function element(tag,text,className='') {const node=document.createElement(tag);node.textContent=text;node.className=className;return node;}
export function createShortageDialog(onClose=()=>{}) {
  const dialog=document.createElement('dialog');dialog.className='shortage-dialog';dialog.id='shortage-dialog';dialog.setAttribute('aria-labelledby','shortage-dialog-title');
  const header=element('div','','shortage-dialog-header'),title=element('h2','Report ingredient shortage');title.id='shortage-dialog-title';
  const close=element('button','Close','shortage-control');close.type='button';header.append(title,close);
  const context=element('p','','shortage-context'),feedback=element('p','','shortage-feedback');feedback.setAttribute('role','status');feedback.hidden=true;
  const status=element('p','','shortage-context'),progress=element('ol','','shortage-progress');progress.setAttribute('aria-label','Shortage request progress');
  const caption=element('h3','Remaining plan shortage');
  const region=element('div','','shortage-scroll');region.tabIndex=0;region.setAttribute('role','region');region.setAttribute('aria-label','Shortage ingredient quantities');
  const table=document.createElement('table'),head=document.createElement('thead'),headRow=document.createElement('tr');
  for(const text of ['Ingredient','Required','Available now','Missing']) {const th=element('th',text);th.scope='col';headRow.append(th);}
  head.append(headRow);const rows=document.createElement('tbody');table.append(head,rows);region.append(table);
  const note=element('p','This request covers the remaining plan shortage. Purchasing processes the purchase. Inventory records the delivery before ingredients become available.','shortage-context');
  const actions=element('div','','shortage-dialog-actions'),recheck=element('button','Recheck availability','shortage-control'),submit=element('button','Report shortage to Purchasing','shortage-control primary');
  recheck.type=submit.type='button';actions.append(recheck,submit);
  dialog.append(header,context,feedback,status,progress,caption,region,note,actions);document.body.append(dialog);
  let reference,opener;
  const notify=(text,error=false)=>{feedback.hidden=false;feedback.textContent=text;feedback.classList.toggle('is-error',error);};
  function render() {
    const {plan,branch,shortages}=shortageDetails(reference),active=activeShortageRequest(reference),request=active||latestShortageRequest(reference);
    context.textContent=`${branch.name} · ${plan.reference} · Needed by ${plan.date}`;
    rows.replaceChildren(...shortages.map(line=>{const row=document.createElement('tr');for(const text of [line.name,...['required','available','shortage'].map(key=>`${formatQuantity(line[key])} ${line.unit}`)])row.append(element('td',text));return row;}));
    region.hidden=!shortages.length;caption.textContent=shortages.length?'Remaining plan shortage':'No current ingredient shortages';
    status.textContent=request?`${request.reference} · ${shortageRequestStatus(request)} · Reported ${new Date(request.submittedAt).toLocaleString('en-PH',{timeZone:'Asia/Manila'})}`:'Destination: Purchasing';
    const receiver=readReceiverState(),response=request&&receiver.responses[request.reference],delivery=request&&receiver.replenishments[request.reference];
    progress.replaceChildren(...[['Reported to Purchasing',Boolean(request)],['Purchase arranged',response?.decision==='Purchase arranged'],['Delivery received by Inventory',Boolean(delivery)],['Availability sufficient',Boolean(delivery)&&!shortages.length]].map(([label,done])=>element('li',`${done?'Done':'Pending'} · ${label}`,done?'is-done':'')));
    progress.hidden=!request;submit.disabled=Boolean(active)||!shortages.length;
    submit.textContent=active?'Already reported':request?'Report remaining shortage to Purchasing':'Report shortage to Purchasing';
    note.textContent=response?.decision==='Rejected'?'Purchasing rejected the request. Production remains blocked where ingredients are insufficient.':'This request covers the remaining plan shortage. Purchasing processes the purchase. Inventory records the delivery before ingredients become available.';
  }
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{onClose();if(opener?.isConnected&&!opener.hidden)opener.focus();});
  recheck.addEventListener('click',()=>{try{checkPlanMaterials(reference);render();notify('Availability refreshed from the current Inventory records.');}catch(error){notify(error.message,true);}});
  submit.addEventListener('click',()=>{try{const request=reportShortage(reference);render();notify(`${request.reference} submitted to Purchasing (mock). Ingredients have not been added to stock.`);}catch(error){notify(error.message,true);}});
  return {open(planReference,trigger){reference=planReference;opener=trigger;feedback.hidden=true;try{checkPlanMaterials(reference);render();dialog.showModal();close.focus();}catch(error){submit.disabled=true;feedback.hidden=false;feedback.textContent=error.message;if(!dialog.open)dialog.showModal();close.focus();}}};
}

import { renderProductionTimeline } from '../components/production-timeline.js';
import { readReceiverState } from '../data/mock-receiver-state.js';
import { initializeLayout } from '../components/operations-layout.js';
import { getProductionResultSnapshot, saveProductionResult, finalizeProductionResult, submitBatchResults, financeSubmissionFor, submitProductionRecordToFinance } from '../data/production-results-store.js';
import { resultStorageKey, resultStorageNotice } from '../data/production-results-state.js';
import { listProductionResults, resultTotals, resultStatus, resultEditBlocker, finalizeBlocker, resultMaterialKey, resultCsv, unusedMaterials } from '../data/production-results-model.js';
import { formatQuantity } from '../recipes/recipe-list.js';
import { formatPlanDate } from '../production-plans/plan-list.js';

initializeLayout('production-results','Production Results');
const find=selector=>document.querySelector(selector);
const dialog=find('#result-dialog'),close=find('#close-result'),form=find('#result-form');
let snapshot=getProductionResultSnapshot(),currentReference,opener,dirty=false;
const pieces=value=>`${formatQuantity(value)} pcs`;
const varianceText=value=>`${value>0?'+':''}${formatQuantity(value)} pcs`;
function element(tag,text,className=''){const node=document.createElement(tag);node.textContent=text;if(className)node.className=className;return node;}
function message(selector,text,error=false){const node=find(selector);node.textContent=text;node.hidden=!text;node.classList.toggle('is-error',error);}
function row(values){const node=document.createElement('tr');for(const value of values){const cell=document.createElement('td');if(typeof value==='object'&&value!==null)cell.append(value);else cell.textContent=value;node.append(cell);}return node;}
function summary(container,entries){container.replaceChildren(...entries.map(([label,value])=>{const group=document.createElement('div');group.append(element('dt',label),element('dd',value));return group;}));}
function badge(status){return element('span',status,`result-badge ${status==='Completed'?'success':status==='Not recorded'?'muted':'warning'}`);}
function currentOrder(){return snapshot.orders.find(order=>order.reference===currentReference);}
function currentRecord(){return snapshot.records[currentReference];}
function renderList(){
  const filters={query:find('#result-search').value,date:find('#result-date').value,status:find('#result-status').value};
  const all=listProductionResults(snapshot.orders,snapshot.records),matches=listProductionResults(snapshot.orders,snapshot.records,filters),filtered=!!(filters.query||filters.date||filters.status);
  find('#result-count').textContent=filtered?`${matches.length} of ${all.length} batches`:`${all.length} batches`;
  find('#clear-result-filters').hidden=!filtered;find('#empty-clear-result-filters').hidden=!filtered;
  const totals=resultTotals(matches);
  summary(find('#result-totals'),[['Actual output',pieces(totals.actual)],['Accepted',pieces(totals.accepted)],['Defective',pieces(totals.defective)]]);
  find('#result-rows').replaceChildren(...matches.map(({order,record,status})=>{
    const identity=element('div','');identity.append(element('strong',order.reference),element('small',order.batchReference));
    const quality=record?element('div',''):null;if(quality)quality.append(element('span',`${record.accepted} accepted`),element('small',`${record.defective} defective`));
    const action=element('button',record?'View result':'Record results','result-button view-result');action.type='button';action.dataset.order=order.reference;action.setAttribute('aria-label',`${record?'View result':'Record results'} ${order.reference}`);action.setAttribute('aria-haspopup','dialog');action.addEventListener('click',()=>openResult(order.reference,action));
    return row([identity,order.product,pieces(order.quantity),record?pieces(record.actual):'Not recorded',quality||'Not recorded',record?varianceText(record.actual-order.quantity):'Not recorded',badge(status),action]);
  }));
  find('#result-table-region').hidden=!matches.length;find('#results-empty').hidden=!!matches.length;
  find('#results-empty-title').textContent=all.length?'No results found':'No batches available for recording';
  find('#results-empty-message').textContent=all.length?'Try another search, date or record status.':'Started and completed production batches will appear here.';
}
function numericInput(id,label,value,disabled){const input=document.createElement('input');input.id=id;input.type='number';input.min='0';input.step='any';input.required=true;input.value=value??'';input.disabled=disabled;input.setAttribute('aria-label',label);return input;}
function renderDetails(){
  const order=currentOrder(),record=currentRecord(),blocker=resultEditBlocker(order,record),locked=!!blocker;dirty=false;
  find('#result-detail-title').textContent=`Production result · ${order.batchReference}`;
  summary(find('#result-summary'),[['Order',order.reference],['Batch',order.batchReference],['Plan',order.planReference],['Product',order.product],['Planned quantity',pieces(order.quantity)],['Production date',formatPlanDate(order.date)],['Order status',order.status],['Record status',resultStatus(record)]]);
  find('#result-lock-reason').textContent=blocker;find('#result-lock-reason').hidden=!blocker;
  for(const [id,key]of [['#actual-output','actual'],['#accepted-output','accepted'],['#defective-output','defective']]){find(id).value=record?.[key]??'';find(id).disabled=locked;}
  find('#defect-reason').value=record?.defectReason||'';find('#defect-reason').disabled=locked;
  find('#consumption-rows').replaceChildren(...order.materials.map((material,index)=>{
    const saved=record?.materials.find(line=>line.ingredientKey===resultMaterialKey(material));
    const consumed=numericInput(`consumed-${index}`,`Consumed ${material.name} (${material.unit})`,saved?.consumed,locked);
    const waste=numericInput(`waste-${index}`,`Wasted ${material.name} (${material.unit})`,saved?.waste??0,locked);
    const unused=element('span','Not recorded');unused.id=`unused-${index}`;
    const reason=document.createElement('input');reason.id=`waste-reason-${index}`;reason.type='text';reason.maxLength=200;reason.value=saved?.wasteReason||'';reason.disabled=locked;reason.setAttribute('aria-label',`Waste reason for ${material.name}`);
    return row([material.name,formatQuantity(material.issued),consumed,waste,unused,material.unit,reason]);
  }));
  find('#save-result').hidden=locked;
  renderProductionTimeline(find('#result-timeline'),order.progress);
  const transfer=record?.transfer;
  summary(find('#transfer-summary'),[['Accepted for transfer',record?pieces(record.accepted):'Save output and quality first'],['Transfer status',transfer?.status||(record?.accepted===0?'Not required — no accepted products':'Prepared automatically on submission')],...(transfer?[['Transfer reference',transfer.reference],['Transfer quantity',pieces(transfer.quantity)],['Inventory receipt',transfer.receipt?.reference||'Awaiting Inventory confirmation'],['Received quantity',transfer.receipt?pieces(transfer.receipt.quantity):'Not confirmed']]:[])]);
  const finalBlocker=finalizeBlocker(order,record);
  find('#completion-reason').textContent=finalBlocker||'The result and required Inventory receipt are complete.';
  find('#finalize-result').hidden=!!record?.finalized;find('#finalize-result').disabled=!!finalBlocker;
  find('#finance-section').hidden=!record;
  summary(find('#finance-summary'),record?[['Record reference',record.reference],['Record status',resultStatus(record)],['Actual / accepted / defective',`${record.actual} / ${record.accepted} / ${record.defective} pcs`],['Production variance',varianceText(record.actual-order.quantity)]]:[]);

  find('#report-receipt').textContent=record?.inventoryReport?.receivedAt ? `Report acknowledged - ${record.inventoryReport.reference}` : record?.inventoryReport ? 'Submitted - awaiting Inventory acknowledgement' : record?.finalized ? 'Completed historical record' : 'Not submitted';
  const submissionButton=find('#submit-batch-results');
  submissionButton.hidden=Boolean(record?.finalized);
  submissionButton.disabled=!record||Boolean(order.cancellationRequest)||order.status!=='In progress'||order.progress.submitted;
  submissionButton.textContent=order.progress.submitted?'Submitted to Inventory':record?.inventoryReport?'Submit remaining records':'Submit results to Inventory';
  summary(find('#inventory-submissions-summary'),[
    ['Production report',record?.inventoryReport?.submissionReference||record?.inventoryReport?.reference||(record?.finalized?'Historical submission not recorded':'Not submitted')],
    ['Finished goods',record?.accepted===0?'Not required':transfer?.submissionReference||transfer?.receipt?.reference||'Prepared automatically on submission'],
    ['Unused-material return',!record?'Save results first':unusedMaterials(order,record).length?(record.materialReturn?.submissionReference||'Included on submission'):'Not required'],
  ]);
  const unused = record ? unusedMaterials(order,record) : [];
  find('#unused-return-summary').textContent = record ? (unused.length ? unused.map(item=>`${item.name}: ${formatQuantity(item.quantity)} ${item.unit}`).join(' · ') : 'No unused materials to return.') : 'Save material consumption first.';
  const finance=financeSubmissionFor(record),response=finance&&readReceiverState().responses[finance.reference];
  const financeStatus=!record?.finalized?'Sent automatically when production is finalized.':finance
    ? `${finance.reference} · ${response?.receivedAt?`Acknowledged by Finance · ${response.reference}`:'Submitted — awaiting Finance acknowledgement'} · Submitted ${new Date(finance.submittedAt).toLocaleString('en-PH',{timeZone:'Asia/Manila'})}`
    : 'Completed · Finance submission pending. Send the finalized record below.';
  find('#finance-status').textContent=financeStatus;
  find('#send-finance').hidden=!record?.finalized||Boolean(finance);
  find('#finance-section').open=Boolean(record?.finalized);

  updateLiveValues();
}
function updateLiveValues(){
  const order=currentOrder(),actual=find('#actual-output').value;
  find('#live-variance').textContent=actual.trim()===''?'Variance: not recorded':`Variance: ${varianceText(Number(actual)-order.quantity)}`;
  find('#defect-reason-field').hidden=!(Number(find('#defective-output').value)>0);
  order.materials.forEach((material,index)=>{
    const used=find(`#consumed-${index}`).value,waste=find(`#waste-${index}`).value;
    find(`#unused-${index}`).textContent=used.trim()===''||waste.trim()===''?'Not recorded':formatQuantity(Number((material.issued-Number(used)-Number(waste)).toFixed(6)));
    find(`#waste-reason-${index}`).hidden=!(Number(waste)>0);
    find(`#waste-reason-${index}`).required=Number(waste)>0;
  });
}
function draftValues(){return {actual:find('#actual-output').value.trim()===''?NaN:Number(find('#actual-output').value),accepted:find('#accepted-output').value.trim()===''?NaN:Number(find('#accepted-output').value),defective:find('#defective-output').value.trim()===''?NaN:Number(find('#defective-output').value),defectReason:find('#defect-reason').value,materials:currentOrder().materials.map((material,index)=>({ingredientKey:resultMaterialKey(material),consumed:find(`#consumed-${index}`).value.trim()===''?NaN:Number(find(`#consumed-${index}`).value),waste:find(`#waste-${index}`).value.trim()===''?NaN:Number(find(`#waste-${index}`).value),wasteReason:find(`#waste-reason-${index}`).value}))};}
function openResult(reference,trigger,section='output'){currentReference=reference;opener=trigger;message('#result-feedback','');find('#finance-section').open=false;renderDetails();selectResultTab(section);dialog.showModal();dialog.scrollTop=0;close.focus();}
function perform(action,success){try{action();snapshot=getProductionResultSnapshot();renderList();renderDetails();message('#result-feedback',success);return true;}catch(error){snapshot=getProductionResultSnapshot();renderList();renderDetails();message('#result-feedback',error.message,true);return false;}}
form.addEventListener('input',()=>{dirty=true;updateLiveValues();message('#result-feedback','Unsaved changes. Save results before submitting.');});
form.addEventListener('submit',event=>{event.preventDefault();if(perform(()=>saveProductionResult(currentReference,draftValues()),'Results saved. Review before submitting to Inventory.'))selectResultTab('transfer',true);});
find('#submit-batch-results').addEventListener('click',()=>perform(()=>{if(dirty)throw new Error('Save changes before submitting.');submitBatchResults(currentReference);},'Production report and required transfer requests submitted together. Awaiting Inventory confirmation.'));
find('#finalize-result').addEventListener('click',()=>perform(()=>{if(dirty)throw new Error('Save changes before finalizing production.');finalizeProductionResult(currentReference);},'Production completed and submitted to Finance. Awaiting Finance acknowledgement.'));
find('#send-finance').addEventListener('click',()=>perform(()=>submitProductionRecordToFinance(currentReference),'Finalized record submitted. Awaiting Finance acknowledgement.'));
find('#export-result').addEventListener('click',()=>{
  const record=currentRecord();if(!record)return;
  const blob=new Blob([resultCsv(currentOrder(),record)],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`production-${record.reference}.csv`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);message('#result-feedback','CSV exported. Export does not change the Finance submission status.');
});
function clearFilters(){for(const selector of ['#result-search','#result-date','#result-status'])find(selector).value='';renderList();find('#result-search').focus();}
find('#result-search').addEventListener('input',renderList);for(const selector of ['#result-date','#result-status'])find(selector).addEventListener('change',renderList);
find('#clear-result-filters').addEventListener('click',clearFilters);find('#empty-clear-result-filters').addEventListener('click',clearFilters);
close.addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>{if(dirty)message('#results-notice','Unsaved changes were discarded.');dirty=false;const replacement=find(`#result-rows button[data-order="${currentReference}"]`);(opener?.isConnected?opener:replacement||find('#result-search')).focus();});
window.addEventListener('storage',event=>{if([resultStorageKey,'pan-de-gaianna.operations.orders.v1','pan-de-gaianna.operations.planning.v1','pan-de-gaianna.operations.receiver.v1','pan-de-gaianna.operations.handoffs.v1'].includes(event.key))location.reload();});
const resultTabs=[...document.querySelectorAll('[data-result-tab]')];
function selectResultTab(name, focus=false) {
  if(!['output','waste','transfer'].includes(name))name='output';
  for (const tab of resultTabs) { const selected=tab.dataset.resultTab===name; tab.setAttribute('aria-selected',String(selected)); tab.tabIndex=selected?0:-1; find('#'+tab.getAttribute('aria-controls')).hidden=!selected; if(selected&&focus)tab.focus(); }
  find('#save-result').parentElement.hidden=name==='transfer';
}
for (const [index,tab] of resultTabs.entries()) {
  tab.addEventListener('click',()=>selectResultTab(tab.dataset.resultTab));
  tab.addEventListener('keydown',event=>{const next=event.key==='ArrowRight'?(index+1)%3:event.key==='ArrowLeft'?(index+2)%3:event.key==='Home'?0:event.key==='End'?2:null;if(next!==null){event.preventDefault();selectResultTab(resultTabs[next].dataset.resultTab,true);}});
}
renderList();
const requestedOrder=new URL(location.href).searchParams.get('order');
const requestedTrigger=[...find('#result-rows').querySelectorAll('button')].find(button=>button.dataset.order===requestedOrder);
if(requestedTrigger)openResult(requestedOrder,requestedTrigger,new URL(location.href).searchParams.get('tab')||'output');
if(resultStorageNotice)message('#results-notice',resultStorageNotice,true);

window.addEventListener('storage',event=>{if(event.key==='pan-de-gaianna.operations.batch-processing.v1')location.reload();});

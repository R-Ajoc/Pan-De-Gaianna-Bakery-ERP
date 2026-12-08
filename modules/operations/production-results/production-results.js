import { renderProductionTimeline } from '../components/production-timeline.js';
import { initializeLayout } from '../components/operations-layout.js';
import { icon } from '../components/icons.js';
import { getProductionResultSnapshot, saveProductionResult, finalizeProductionResult, submitBatchResults } from '../data/production-results-store.js';
import { resultStorageKey, resultStorageNotice } from '../data/production-results-state.js';
import { listProductionResults, resultStatus, resultEditBlocker, finalizeBlocker, resultMaterialKey, resultCsv, unusedMaterials } from '../data/production-results-model.js';
import { formatQuantity } from '../recipes/recipe-list.js';
import { formatPlanDate } from '../production-plans/plan-list.js';

initializeLayout('production-results','Production Results');
const find=selector=>document.querySelector(selector);
const detail=find('#result-detail'),form=find('#result-form');
const resultTabs=[...detail.querySelectorAll('[data-result-tab]')];
const tabNames=resultTabs.map(tab=>tab.dataset.resultTab);
let snapshot=getProductionResultSnapshot(),currentReference,returnReference,listScroll=0,dirty=false;
const pieces=(value,unit=currentOrder()?.unit||'pcs')=>`${formatQuantity(value)} ${unit}`;
const varianceText=(value,unit=currentOrder()?.unit||'pcs')=>`${value>0?'+':''}${formatQuantity(value)} ${unit}`;
function element(tag,text,className=''){const node=document.createElement(tag);node.textContent=text;if(className)node.className=className;return node;}
function message(selector,text,error=false){const node=find(selector);node.textContent=text;node.hidden=!text;node.classList.toggle('is-error',error);}
function cell(value,className=''){const node=document.createElement('td');if(className)node.className=className;if(typeof value==='object'&&value!==null)node.append(value);else node.textContent=value;return node;}
function row(values){const node=document.createElement('tr');node.append(...values.map(value=>value instanceof HTMLTableCellElement?value:cell(value)));return node;}
function summary(container,entries){container.replaceChildren(...entries.map(([label,value])=>{const group=document.createElement('div');group.append(element('dt',label),element('dd',value));return group;}));}
// Same tone set as Production Orders: info = in progress here, warning = waiting on another department.
const badgeTones={'Not recorded':'muted',Draft:'info','Transfer prepared':'info','Awaiting Inventory':'warning','Ready to finalize':'success',Completed:'success'};
function badge(status){return element('span',status,`result-badge ${badgeTones[status]||'muted'}`);}
function currentOrder(){return snapshot.orders.find(order=>order.reference===currentReference);}
function currentRecord(){return snapshot.records[currentReference];}
function plainClick(event){return event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey;}
function resultUrl(reference,tab){const url=new URL(location.href);url.searchParams.set('order',reference);if(tab&&tab!=='output')url.searchParams.set('tab',tab);else url.searchParams.delete('tab');return url;}
function listUrl(){const url=new URL(location.href);url.searchParams.delete('order');url.searchParams.delete('tab');return url;}

const viewFilters={open:row=>row.status!=='Completed',record:row=>row.status==='Not recorded',all:()=>true};
const viewDescriptions={open:'Open results · completed records excluded · newest first',record:'Batches awaiting results · newest first',all:'All results · newest production date first'};
let currentView='open';
function setFiltersExpanded(expanded){find('#result-filters').hidden=!expanded;find('#toggle-result-filters').setAttribute('aria-expanded',String(expanded));}
function renderList(){
  const filters={query:find('#result-search').value,date:find('#result-date').value,status:find('#result-status').value};
  const all=listProductionResults(snapshot.orders,snapshot.records),matches=listProductionResults(snapshot.orders,snapshot.records,filters).filter(viewFilters[currentView]),filtered=!!(filters.query.trim()||filters.date||filters.status);
  find('#result-count').textContent=`${matches.length} of ${all.length} batches`;
  find('#result-view-description').textContent=viewDescriptions[currentView];
  find('#toggle-result-filters').textContent=filters.date||filters.status?'Filters applied':'Filters';
  for(const button of document.querySelectorAll('[data-result-view]'))button.setAttribute('aria-pressed',String(button.dataset.resultView===currentView));
  find('#clear-result-filters').hidden=!filtered;find('#empty-clear-result-filters').hidden=!filtered;
  const recorded=matches.filter(({record})=>record);
  const grouped=field=>{const units=new Map();for(const {order,record} of recorded)units.set(order.unit,(units.get(order.unit)||0)+record[field]);return [...units].map(([unit,value])=>pieces(value,unit)).join(' / ')||'0';};
  find('#result-totals').hidden=!recorded.length;
  summary(find('#result-totals'),[['Actual output',grouped('actual')],['Accepted',grouped('accepted')],['Defective',grouped('defective')]]);
  find('#result-rows').replaceChildren(...matches.map(({order,record,status})=>{
    const label=record?'View result':'Record results';
    const link=element('a',order.reference,'result-link');link.href=resultUrl(order.reference).href;link.dataset.order=order.reference;link.setAttribute('aria-label',`${label} ${order.reference}`);
    link.addEventListener('click',event=>{if(plainClick(event)){event.preventDefault();openResult(order.reference,{navigate:true});}});
    const identity=element('div','');identity.append(link,element('small',order.batchReference));
    const quality=record?element('div',''):null;if(quality)quality.append(element('span',`${formatQuantity(record.accepted)} accepted`),element('small',`${formatQuantity(record.defective)} defective`));
    const chevron=element('span','','result-row-chevron');chevron.innerHTML=icon('chevron');chevron.setAttribute('aria-hidden','true');
    const node=row([identity,order.product,cell(pieces(order.quantity,order.unit),'numeric'),cell(record?pieces(record.actual,order.unit):'Not recorded','numeric'),quality||'Not recorded',cell(record?varianceText(record.actual-order.quantity,order.unit):'Not recorded','numeric'),badge(status),cell(chevron,'result-navigation-cell')]);
    node.className='result-navigation-row';
    node.addEventListener('click',event=>{if(!plainClick(event)||event.target.closest('a,button,input,select,textarea')||window.getSelection()?.toString())return;openResult(order.reference,{navigate:true});});
    return node;
  }));
  find('#result-table-region').hidden=!matches.length;find('#results-empty').hidden=!!matches.length;
  find('#results-empty-icon').innerHTML=icon(filtered?'search':'results');
  let emptyTitle='No batches available for recording',emptyMessage='Started and completed production batches will appear here.';
  if(all.length&&filtered){emptyTitle='No matching results';emptyMessage='Try another search, date or record status, or clear your filters.';}
  else if(all.length&&currentView==='open'){emptyTitle='No open results';emptyMessage='Every batch is finalized. Completed records remain available in All results.';}
  else if(all.length&&currentView==='record'){emptyTitle='No batches awaiting results';emptyMessage='Every started batch has recorded results. Open All results to review them.';}
  find('#results-empty-title').textContent=emptyTitle;find('#results-empty-message').textContent=emptyMessage;
  find('#empty-all-results').hidden=!all.length||currentView==='all';
}

function numericInput(id,label,value,disabled){const input=document.createElement('input');input.id=id;input.type='number';input.min='0';input.step='any';input.required=true;input.value=value??'';input.disabled=disabled;input.setAttribute('aria-label',label);return input;}

// One primary action per record, shown in the header with its reason (matches Production Orders).
function nextAction(order,record){
  if(record?.finalized)return {type:'none',reason:'This production record is complete.'};
  if(!record)return {type:'none',reason:resultEditBlocker(order,record)||'Record output, quality, consumption and waste, then save the results.'};
  const progress=order.progress;
  if(progress.action.type==='finalize')return {type:'finalize',label:'Finalize production',reason:progress.action.reason};
  const canSubmit=!order.cancellationRequest&&order.status==='In progress'&&!progress.submitted;
  if(canSubmit)return {type:'submit',label:record.inventoryReport?'Submit remaining records':'Submit results to Inventory',reason:'Sends the production report, accepted goods and any unused-material return to Inventory together.'};
  return {type:'none',reason:progress.action.reason||finalizeBlocker(order,record)};
}
function renderNextAction(){
  const order=currentOrder(),record=currentRecord(),next=nextAction(order,record),button=find('#result-next-action');
  button.hidden=next.type==='none';button.textContent=next.label||'';button.dataset.action=next.type;
  button.disabled=dirty;
  find('#result-next-reason').textContent=dirty&&next.type!=='none'?'Save your changes before continuing.':next.reason;
  renderProductionTimeline(find('#result-timeline'),order.progress,{actionButton:button});
}

function renderDetails(){
  const order=currentOrder(),record=currentRecord(),blocker=resultEditBlocker(order,record),locked=!!blocker,status=resultStatus(record);dirty=false;
  for(const [id,label]of [['actual-output','Actual output'],['accepted-output','Accepted'],['defective-output','Defective']])find(`label[for="${id}"]`).textContent=`${label} (${order.unit})`;
  find('#result-detail-title').textContent=`Production result ${order.batchReference}`;
  find('#result-status-badge').replaceChildren(badge(status));
  find('#result-product-batch').textContent=`${order.product} · ${order.batchReference}`;
  find('#result-planned').textContent=pieces(order.quantity);
  find('#result-date-value').textContent=formatPlanDate(order.date);
  const orderLink=find('#result-order-link');orderLink.textContent=order.reference;orderLink.href=`../production-orders/production-orders.html?order=${encodeURIComponent(order.reference)}`;
  const planLink=find('#result-plan-link');planLink.textContent=order.planReference;planLink.href=`../production-plans/production-plans.html?plan=${encodeURIComponent(order.planReference)}`;
  // Lock messages that just restate a finished record are already conveyed by the badge.
  const showLock=!!blocker&&!record?.finalized;
  find('#result-lock-reason').textContent=blocker;find('#result-lock-strip').hidden=!showLock;
  for(const [id,key]of [['#actual-output','actual'],['#accepted-output','accepted'],['#defective-output','defective']]){find(id).value=record?.[key]??'';find(id).disabled=locked;}
  find('#defect-reason').value=record?.defectReason||'';find('#defect-reason').disabled=locked;
  find('#consumption-rows').replaceChildren(...order.materials.map((material,index)=>{
    const saved=record?.materials.find(line=>line.ingredientKey===resultMaterialKey(material));
    // New records start from the recipe standard (backflushing): consumed = deducted for batch.
    // The Baker edits only the ingredients that differed. Saved records keep their saved values.
    const consumed=numericInput(`consumed-${index}`,`Consumed ${material.name} (${material.unit})`,saved?.consumed??(locked?undefined:material.issued),locked);
    const waste=numericInput(`waste-${index}`,`Wasted ${material.name} (${material.unit})`,saved?.waste??0,locked);
    const unused=element('span','Not recorded');unused.id=`unused-${index}`;
    const reason=document.createElement('input');reason.id=`waste-reason-${index}`;reason.type='text';reason.maxLength=200;reason.value=saved?.wasteReason||'';reason.disabled=locked;reason.setAttribute('aria-label',`Waste reason for ${material.name}`);
    return row([material.name,formatQuantity(material.issued),consumed,waste,unused,material.unit,reason]);
  }));
  const save=find('#save-result');
  save.textContent=record?'Save changes':'Save results';
  save.className=`result-button ${record?'secondary':'primary'}`;
  find('#result-form-actions').dataset.locked=String(locked);
  const transfer=record?.transfer;
  summary(find('#transfer-summary'),[['Accepted for transfer',record?pieces(record.accepted):'Save output and quality first'],['Transfer status',transfer?.status||(record?.accepted===0?'Not required — no accepted products':'Prepared automatically on submission')],...(transfer?[['Transfer reference',transfer.reference],['Transfer quantity',pieces(transfer.quantity)],['Inventory receipt',transfer.receipt?.reference||'Awaiting Inventory confirmation'],['Received quantity',transfer.receipt?pieces(transfer.receipt.quantity):'Not confirmed']]:[])]);
  find('#completion-reason').textContent=record?.finalized?'Production is finalized.':finalizeBlocker(order,record)||'The result and required Inventory receipt are complete.';
  find('#report-receipt').textContent=record?.inventoryReport?.receivedAt?`Report acknowledged · ${record.inventoryReport.reference}`:record?.inventoryReport?'Submitted · awaiting Inventory acknowledgement':record?.finalized?'Completed historical record':'Not submitted';
  summary(find('#inventory-submissions-summary'),[
    ['Production report',record?.inventoryReport?.submissionReference||record?.inventoryReport?.reference||(record?.finalized?'Historical submission not recorded':'Not submitted')],
    ['Finished goods',record?.accepted===0?'Not required':transfer?.submissionReference||transfer?.receipt?.reference||'Prepared automatically on submission'],
    ['Unused-material return',!record?'Save results first':unusedMaterials(order,record).length?(record.materialReturn?.submissionReference||'Included on submission'):'Not required'],
  ]);
  const unused=record?unusedMaterials(order,record):[];
  find('#unused-return-summary').textContent=record?(unused.length?unused.map(item=>`${item.name}: ${formatQuantity(item.quantity)} ${item.unit}`).join(' · '):'No unused materials to return.'):'Save material consumption first.';
  find('#export-result').hidden=!record;
  document.title=`${order.batchReference} | Production Results | Pan De Gianna ERP`;
  updateLiveValues();
  renderNextAction();
}
function updateLiveValues(){
  const order=currentOrder(),actual=find('#actual-output').value;
  find('#live-variance').textContent=actual.trim()===''?'Variance: not recorded':`Variance: ${varianceText(Number(actual)-order.quantity)}`;
  find('#defect-reason-field').hidden=!(Number(find('#defective-output').value)>0);
  order.materials.forEach((material,index)=>{
    const used=find(`#consumed-${index}`).value,waste=find(`#waste-${index}`).value;
    const recorded=used.trim()!==''&&waste.trim()!=='';
    const unusedQuantity=Number((material.issued-Number(used)-Number(waste)).toFixed(6));
    // Flag the row while typing when consumed + wasted exceeds the batch deduction; Save still validates.
    const over=recorded&&unusedQuantity<0;
    find(`#unused-${index}`).textContent=!recorded?'Not recorded':over?`Over by ${formatQuantity(-unusedQuantity)}`:formatQuantity(unusedQuantity);
    find(`#consumed-${index}`).closest('tr').classList.toggle('is-over-deducted',over);
    for(const id of [`#consumed-${index}`,`#waste-${index}`])find(id).setAttribute('aria-invalid',String(over));
    find(`#waste-reason-${index}`).hidden=!(Number(waste)>0);
    find(`#waste-reason-${index}`).required=Number(waste)>0;
  });
}
function draftValues(){const number=selector=>find(selector).value.trim()===''?NaN:Number(find(selector).value);return {actual:number('#actual-output'),accepted:number('#accepted-output'),defective:number('#defective-output'),defectReason:find('#defect-reason').value,materials:currentOrder().materials.map((material,index)=>({ingredientKey:resultMaterialKey(material),consumed:number(`#consumed-${index}`),waste:number(`#waste-${index}`),wasteReason:find(`#waste-reason-${index}`).value}))};}

function selectResultTab(name,focus=false,updateUrl=false){
  if(!tabNames.includes(name))name='output';
  for(const tab of resultTabs){const selected=tab.dataset.resultTab===name;tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;find('#'+tab.getAttribute('aria-controls')).hidden=!selected;if(selected&&focus)tab.focus();}
  const actions=find('#result-form-actions');actions.hidden=name==='transfer'||actions.dataset.locked==='true';
  // One visible primary action: beside the current step on the progress tab, in the header elsewhere.
  for(const selector of ['#result-next-action','#result-next-reason'])find(selector).classList.toggle('is-shown-in-stepper',name==='transfer');
  if(updateUrl)history.replaceState(history.state,'',resultUrl(currentReference,name));
}

function discardNotice(){if(dirty)message('#results-notice','Unsaved changes were discarded.');dirty=false;}
function openResult(reference,{navigate=false,tab}={}){
  if(detail.hidden)listScroll=window.scrollY;else discardNotice();
  if(navigate){returnReference=reference;history.pushState({resultFromList:true},'',resultUrl(reference,tab));}
  currentReference=reference;
  message('#result-feedback','');message('#results-notice','');
  renderDetails();
  selectResultTab(new URL(location.href).searchParams.get('tab'));
  find('#back-to-results').href=listUrl().href;
  find('#results-list').hidden=true;find('#results-heading').hidden=true;detail.hidden=false;
  window.scrollTo(0,0);
  find('#result-detail-title').focus({preventScroll:true});
}
function showList(){
  const wasDetail=!detail.hidden;
  if(wasDetail)discardNotice();
  detail.hidden=true;find('#results-list').hidden=false;find('#results-heading').hidden=false;
  document.title='Production Results | Pan De Gianna ERP';
  if(wasDetail){
    renderList();
    const link=find(`#result-rows a[data-order="${CSS.escape(returnReference||currentReference||'')}"]`);
    (link||find('#results-title')).focus({preventScroll:true});
    window.scrollTo(0,listScroll);
  }
  currentReference=undefined;
}
function route(){
  const reference=new URL(location.href).searchParams.get('order');
  if(reference&&listProductionResults(snapshot.orders,snapshot.records).some(({order})=>order.reference===reference))openResult(reference);
  else{showList();if(reference)message('#results-notice','The requested production result could not be found. Choose a batch from the list.',true);}
}

function perform(action,success){try{action();snapshot=getProductionResultSnapshot();renderList();renderDetails();message('#result-feedback',success);return true;}catch(error){snapshot=getProductionResultSnapshot();renderList();if(dirty)renderNextAction();else renderDetails();message('#result-feedback',error.message,true);return false;}}
form.addEventListener('input',()=>{dirty=true;updateLiveValues();renderNextAction();message('#result-feedback','');});
form.addEventListener('submit',event=>{event.preventDefault();if(perform(()=>saveProductionResult(currentReference,draftValues()),'Results saved. Review them, then submit to Inventory.'))selectResultTab('transfer',true,true);});
find('#result-next-action').addEventListener('click',event=>{
  const type=event.currentTarget.dataset.action;
  if(type==='submit')perform(()=>{if(dirty)throw new Error('Save changes before submitting.');submitBatchResults(currentReference);},'Production report and required transfer requests submitted together. Awaiting Inventory confirmation.');
  else if(type==='finalize')perform(()=>{if(dirty)throw new Error('Save changes before finalizing production.');finalizeProductionResult(currentReference);},'Production completed. Inventory confirmations are recorded.');
});
find('#export-result').addEventListener('click',()=>{
  const record=currentRecord();if(!record)return;
  const blob=new Blob([resultCsv(currentOrder(),record)],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`production-${record.reference}.csv`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);message('#result-feedback','CSV exported. No departmental submission was created.');
});
find('#back-to-results').addEventListener('click',event=>{
  if(!plainClick(event))return;
  event.preventDefault();
  if(history.state?.resultFromList)history.back();
  else{history.pushState(null,'',listUrl());showList();}
});
function clearFilters(){for(const selector of ['#result-search','#result-date','#result-status'])find(selector).value='';renderList();find('#result-search').focus();}
find('#result-search').addEventListener('input',renderList);find('#result-status').addEventListener('change',()=>{if(find('#result-status').value)currentView='all';renderList();});
find('#result-date').addEventListener('change',()=>{if(find('#result-date').value)currentView='all';renderList();});
find('#toggle-result-filters').addEventListener('click',()=>setFiltersExpanded(find('#result-filters').hidden));
for(const button of document.querySelectorAll('[data-result-view]'))button.addEventListener('click',()=>{currentView=button.dataset.resultView;renderList();});
find('#empty-all-results').addEventListener('click',()=>{currentView='all';clearFilters();});
find('#clear-result-filters').addEventListener('click',clearFilters);find('#empty-clear-result-filters').addEventListener('click',clearFilters);
for(const [index,tab] of resultTabs.entries()){
  tab.addEventListener('click',()=>selectResultTab(tab.dataset.resultTab,false,true));
  tab.addEventListener('keydown',event=>{const count=resultTabs.length,next=event.key==='ArrowRight'?(index+1)%count:event.key==='ArrowLeft'?(index-1+count)%count:event.key==='Home'?0:event.key==='End'?count-1:null;if(next!==null){event.preventDefault();selectResultTab(resultTabs[next].dataset.resultTab,true,true);}});
}
window.addEventListener('popstate',route);
window.addEventListener('beforeunload',event=>{if(dirty)event.preventDefault();});
window.addEventListener('storage',event=>{if([resultStorageKey,'pan-de-gaianna.operations.orders.v2','pan-de-gaianna.operations.planning.v2','pan-de-gaianna.operations.receiver.v2','pan-de-gaianna.operations.handoffs.v2','pan-de-gaianna.operations.batch-processing.v2'].includes(event.key))location.reload();});
find('#back-to-results').innerHTML=icon('back');find('#back-to-results').append(element('span','Back to results'));
renderList();
route();
if(resultStorageNotice)message('#results-notice',resultStorageNotice,true);

import { initializeLayout } from '../components/operations-layout.js';
import { getProductionOrders, requestOrderMaterials, acknowledgeOrderReceipt, startOrder, requestOrderCancellation, orderStorageKey, orderStorageNotice } from '../data/production-orders-store.js';
import { filterProductionOrders, startBlocker } from '../data/production-orders-model.js';
import { formatPlanDate, formatPlanTime } from '../production-plans/plan-list.js';
import { getInstructionEntries, formatQuantity } from '../recipes/recipe-list.js';

initializeLayout('production-orders','Production Orders');
const find=selector=>document.querySelector(selector);
const dialog=find('#order-dialog');
const close=find('#close-order');
let orders=getProductionOrders();
let currentReference;
let opener;

function textElement(tag,text,className='') {
  const element=document.createElement(tag);
  element.textContent=text;
  if(className)element.className=className;
  return element;
}
function message(selector,text,error=false) {
  const element=find(selector);
  element.textContent=text;
  element.hidden=!text;
  element.classList.toggle('is-error',error);
}
function row(values) {
  const element=document.createElement('tr');
  for(const value of values) {
    const cell=document.createElement('td');
    if(typeof value==='object'&&value!==null)cell.append(value);
    else cell.textContent=value;
    element.append(cell);
  }
  return element;
}
function summary(container,entries) {
  container.replaceChildren(...entries.map(([label,value])=>{
    const group=document.createElement('div');
    group.append(textElement('dt',label),textElement('dd',value));
    return group;
  }));
}
function statusBadge(status) {
  const tone={Ready:'info','In progress':'warning','On hold':'danger',Completed:'success',Cancelled:'muted'}[status];
  return textElement('span',status,`order-badge ${tone||'muted'}`);
}
function renderList() {
  const query=find('#order-search').value,date=find('#order-date').value,status=find('#order-status').value;
  const matches=filterProductionOrders(orders,{query,date,status});
  const filtered=!!(query||date||status);
  find('#order-count').textContent=filtered?`${matches.length} of ${orders.length} orders`:`${orders.length} orders`;
  find('#clear-order-filters').hidden=!filtered;
  find('#empty-clear-order-filters').hidden=!filtered;
  find('#order-rows').replaceChildren(...matches.map(order=>{
    const identity=document.createElement('div');
    identity.append(textElement('strong',order.reference),textElement('small',order.planReference));
    const schedule=document.createElement('div');
    schedule.append(textElement('span',formatPlanDate(order.date)),textElement('small',formatPlanTime(order.startTime)));
    const action=textElement('button','View order','order-button view-order');
    action.type='button';
    action.dataset.order=order.reference;
    action.setAttribute('aria-label',`View order ${order.reference}`);
    action.setAttribute('aria-haspopup','dialog');
    action.addEventListener('click',()=>openOrder(order.reference,action));
    return row([identity,order.batchReference,order.product,`${formatQuantity(order.quantity)} ${order.unit}`,schedule,statusBadge(order.status),action]);
  }));
  find('#order-table-region').hidden=!matches.length;
  find('#orders-empty').hidden=!!matches.length;
  find('#orders-empty-title').textContent=orders.length?'No orders found':'No production orders available';
  find('#orders-empty-message').textContent=orders.length?'Try another search, date or production status.':'Orders will appear after confirmed plans are released for production.';
}
function currentOrder(){return orders.find(order=>order.reference===currentReference);}
function renderDetails() {
  const order=currentOrder();
  const closed=['Completed','Cancelled'].includes(order.status);
  const allIssued=order.materials.length>0&&order.materials.every(material=>material.issued>=material.required);
  find('#order-detail-title').textContent=`Production order ${order.reference}`;
  summary(find('#order-summary'),[
    ['Batch reference',order.batchReference],['Confirmed plan',order.planReference],['Product',order.product],
    ['Planned batch quantity',`${formatQuantity(order.quantity)} ${order.unit}`],
    ['Schedule',`${formatPlanDate(order.date)} · ${formatPlanTime(order.startTime)}`],
    ['Production status',order.status],['Current stage',order.stage],['Authorization',order.authorized?'Authorized':'Awaiting authorization'],
  ]);
  const milestones=[['Plan confirmed',order.planningStatus==='Confirmed'],['Order authorized',order.authorized],['Materials issued',allIssued],['Receipt acknowledged',order.receiptAcknowledged],['Production started',['In progress','Completed'].includes(order.status)],['Batch finished',order.status==='Completed']];
  find('#order-progress').replaceChildren(...milestones.map(([label,done])=>{
    const item=document.createElement('li');item.className=done?'is-done':'';
    item.append(textElement('span',done?'Complete':'Pending','milestone-state'),textElement('span',label));return item;
  }));
  summary(find('#issuance-summary'),[['Issuance reference',order.issuanceReference||'Awaiting Inventory issuance'],['Receipt',order.receiptAcknowledged?'Acknowledged':'Not acknowledged']]);
  find('#issued-rows').replaceChildren(...order.materials.map(material=>row([material.name,formatQuantity(material.required),formatQuantity(material.issued),material.unit,material.issued>=material.required?'Issued':'Awaiting issuance'])));
  const request=order.materialRequest;
  const requestEntries=[['Request status',request?.status||'No material request recorded']];
  if(request)requestEntries.push(['Request reference',request.reference]);
  if(request?.notes)requestEntries.push(['Request note',request.notes]);
  summary(find('#material-request-summary'),requestEntries);
  find('#material-request-form').hidden=closed||!!request;
  find('#material-request-note').value='';
  find('#start-section').hidden=closed;
  find('#start-checks').replaceChildren(...[
    ['Confirmed plan',order.planningStatus==='Confirmed'],['Authorized order',order.authorized],
    ['All required materials issued',allIssued],['Receipt acknowledged',order.receiptAcknowledged],
  ].map(([label,passed])=>textElement('li',`${passed?'✓':'—'} ${label}`,passed?'check-passed':'check-pending')));
  find('#acknowledge-receipt').hidden=closed||!allIssued||order.receiptAcknowledged;
  const blocker=startBlocker(order);
  find('#start-production').hidden=order.status==='In progress';
  find('#start-production').disabled=!!blocker;
  find('#start-reason').textContent=blocker||'All start checks have passed.';
  const instructions=getInstructionEntries(order.instructions);
  find('#recipe-instructions').hidden=!instructions.length;
  summary(find('#order-instructions'),instructions.map(instruction=>[instruction.label,instruction.value]));
  find('#cancellation-section').hidden=closed;
  const cancellation=order.cancellationRequest;
  summary(find('#cancellation-summary'),cancellation?[
    ['Request status',cancellation.status],['Reason',cancellation.reason],['Material returns',cancellation.materialReturn],
  ]:[]);
  find('#cancellation-summary').hidden=!cancellation;
  find('#cancellation-form').hidden=!!cancellation;
  find('#cancellation-reason').value='';
  find('#return-guidance').textContent=order.materials.some(material=>material.issued>0)?'Unused issued materials require an Inventory return review. Requesting cancellation does not return stock.':'No materials have been issued for this order.';
}
function openOrder(reference,trigger) {
  currentReference=reference;opener=trigger;
  message('#order-feedback','');
  for(const selector of ['#material-request-section','#recipe-instructions','#cancellation-section'])find(selector).open=false;
  renderDetails();dialog.showModal();dialog.scrollTop=0;close.focus();
}
function perform(action,success) {
  try {
    action();orders=getProductionOrders();renderList();renderDetails();message('#order-feedback',success);
  } catch(error){message('#order-feedback',error.message,true);}
}
find('#material-request-form').addEventListener('submit',event=>{
  event.preventDefault();perform(()=>requestOrderMaterials(currentReference,find('#material-request-note').value),'Material request saved in this browser. Inventory handoff is pending.');
});
find('#acknowledge-receipt').addEventListener('click',()=>perform(()=>acknowledgeOrderReceipt(currentReference),'Receipt acknowledged locally. Inventory quantities were not changed.'));
find('#start-production').addEventListener('click',()=>perform(()=>startOrder(currentReference),'Production started in the local order record.'));
find('#cancellation-form').addEventListener('submit',event=>{
  event.preventDefault();perform(()=>requestOrderCancellation(currentReference,find('#cancellation-reason').value),'Cancellation request saved locally for Admin review. The order has not been cancelled.');
});
function clearFilters(){for(const selector of ['#order-search','#order-date','#order-status'])find(selector).value='';renderList();find('#order-search').focus();}
find('#order-search').addEventListener('input',renderList);
for(const selector of ['#order-date','#order-status'])find(selector).addEventListener('change',renderList);
for(const selector of ['#clear-order-filters','#empty-clear-order-filters'])find(selector).addEventListener('click',clearFilters);
close.addEventListener('click',()=>dialog.close());
dialog.addEventListener('close',()=>{
  const replacement=find(`#order-rows button[data-order="${currentReference}"]`);
  (opener?.isConnected?opener:replacement||find('#order-search')).focus();
});
window.addEventListener('storage',event=>{if([orderStorageKey,'pan-de-gaianna.operations.planning.v1'].includes(event.key))location.reload();});
const parameters = new URL(location.href).searchParams;
const linkedPlan = parameters.get('plan');
if (linkedPlan) {
  find('#order-search').value = linkedPlan;
}
renderList();
const linkedOrder = parameters.get('order');
const orderAction = [...find('#order-rows').querySelectorAll('button')].find(action => (
  action.dataset.order === linkedOrder
));
if (orderAction) {
  openOrder(linkedOrder, orderAction);
}
if (orderStorageNotice) {
  message('#orders-notice', orderStorageNotice, true);
}

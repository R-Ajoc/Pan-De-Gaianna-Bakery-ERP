import { getPlanningSnapshot, checkPlanMaterials, planDemand } from '../data/planning-store.js';
import { getProductionOrders } from '../data/production-orders-store.js';
import { readHandoffs } from '../data/handoff-store.js';
import { readReceiverState } from '../data/mock-receiver-state.js';
import { reviewPlan, releasePlan, receiveHandoff, receiveCancelledMaterials } from '../data/mock-receiver.js?v=baker-manager-1';
import { availabilityOf, recipeFor } from '../data/planning-model.js';
import { requireRoleAccess } from '../../../core/auth/route-guard.js';

const authorizedUser = requireRoleAccess(['ROL-01']); // Admin testing tool; departments answer on their own pages

const find = selector => document.querySelector(selector);
function node(tag,text) { const value=document.createElement(tag); value.textContent=text; return value; }
function action(label, callback, disabled=false) {
  const button=node('button',label); button.type='button'; button.className='result-button secondary'; button.disabled=disabled;
  button.addEventListener('click',()=>{try{callback();render();find('#receiver-feedback').textContent='Receiver action saved locally.';}catch(error){find('#receiver-feedback').textContent=error.message;}find('#receiver-feedback').hidden=false;});
  return button;
}
function row(values) { const tr=document.createElement('tr'); for (const value of values) {const td=document.createElement('td');td.append(value instanceof Node?value:document.createTextNode(value));tr.append(td);}return tr; }
function render() {
  const role=find('#receiver-role').value, state=readReceiverState(), snapshot=getPlanningSnapshot(), orders=getProductionOrders();
  find('#manager-planning').hidden=role!=='Manager';
  find('#receiver-plans').replaceChildren(...snapshot.plans.map(plan=>{
    const controls=node('div',''); controls.className='receiver-actions';
    const pending=['Draft','Awaiting approval'].includes(plan.planningStatus);
    controls.append(action(`Check ${plan.reference}`,()=>checkPlanMaterials(plan.reference),!pending),
      action(`Approve ${plan.reference}`,()=>reviewPlan(plan.reference,'Confirmed'),!pending||!plan.materialsChecked),
      action(`Reject ${plan.reference}`,()=>reviewPlan(plan.reference,'Rejected'),!pending),
      action(`Release ${plan.reference}`,()=>releasePlan(plan.reference),plan.planningStatus!=='Confirmed'||orders.some(order=>order.planReference===plan.reference)||state.releases.some(order=>order.planReference===plan.reference)));
    return row([`${plan.reference} · ${plan.targets.map(target=>`${target.recipeReference}: ${target.quantity} ${target.unit||target.recipeSnapshot?.yieldUnit||recipeFor(target.recipeReference)?.yieldUnit||'units'}`).join(', ')}`,`${plan.date} ${plan.startTime}`,plan.planningStatus,availabilityOf(plan),controls]);
  }));
  const demands=snapshot.demands.filter(demand=>demand.additionalRequired>0);
  find('#receiver-demands').replaceChildren(...(demands.length?demands.map(demand=>action(`Create plan for ${demand.reference} · ${demand.additionalRequired} pcs`,()=>planDemand(demand.reference))):[node('p','All requests have planning coverage.')]));
  const submissions=readHandoffs().filter(item=>item.destination===role||(role==='Inventory'&&item.kind==='purchasing-shortage'&&state.responses[item.reference]?.decision==='Purchase arranged'));
  find('#receiver-empty').hidden=submissions.length>0;
  find('#receiver-submissions').replaceChildren(...submissions.map(item=>{
    const response=state.responses[item.reference], controls=node('div',''); controls.className='receiver-actions';
    if (role==='Inventory'&&item.kind==='purchasing-shortage') {
      controls.append(action('Receive replenishment',()=>receiveHandoff(item.reference,'replenish'),Boolean(state.replenishments[item.reference])));
    } else if (role==='Purchasing'&&item.kind==='purchasing-shortage'&&(!response||response.decision==='Acknowledged by Purchasing')) {
      controls.append(action('Process purchase',()=>receiveHandoff(item.reference,'purchase')),action('Reject request',()=>receiveHandoff(item.reference,'reject')));
    } else if (!response&&item.kind==='recipe-review'&&role==='Manager') {
      const reason=document.createElement('input');reason.placeholder='Reason if rejected';reason.setAttribute('aria-label',`Review reason for ${item.reference}`);
      controls.append(reason,action('Approve recipe',()=>receiveHandoff(item.reference,'approve')),action('Reject recipe',()=>receiveHandoff(item.reference,'reject',reason.value)));
    } else if (!response) {
      if (['shortage-review','cancellation-review'].includes(item.kind)) controls.append(action('Approve',()=>receiveHandoff(item.reference,'approve')),action('Reject',()=>receiveHandoff(item.reference,'reject')));
      else controls.append(action(item.kind==='material-request'?'Issue required ingredients':item.kind==='finished-goods'?'Confirm finished-goods receipt':item.kind==='unused-return'?'Confirm unused-material return':item.kind==='production-report'?'Acknowledge production report':item.kind==='new-product'?'Register new product':'Acknowledge record',()=>receiveHandoff(item.reference,item.kind==='material-request'?'issue':'acknowledge')));
    }
    const data=node('div',item.kind.replaceAll('-',' ')), details=document.createElement('details');details.append(node('summary','View submitted data'),node('pre',JSON.stringify(item.payload,null,2)));data.append(details);
    const delivery=state.replenishments[item.reference];
    return row([`${item.reference} · ${item.source}`,data,delivery?`Replenishment received · ${delivery.reference}`:response?`${response.decision} · ${response.reference}`:`Awaiting ${role}`,controls]);
  }));
  const returns=orders.filter(order=>state.decisions[order.reference]?.status==='Awaiting return');
  find('#cancellation-returns').hidden=role!=='Inventory'||!returns.length;
  find('#receiver-returns').replaceChildren(...returns.map(order=>action(`Confirm unused return for ${order.reference}`,()=>receiveCancelledMaterials(order.reference))));
}
if (authorizedUser) {
  find('#receiver-role').addEventListener('change',()=>{find('#receiver-feedback').hidden=true;render();});
  window.addEventListener('storage',()=>location.reload());
  try { render(); } catch(error) {find('#receiver-feedback').hidden=false;find('#receiver-feedback').textContent=error.message;}
}

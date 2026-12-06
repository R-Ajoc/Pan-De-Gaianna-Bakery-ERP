import { initializeLayout } from '../components/operations-layout.js';
import { getPlanningSnapshot, savePlan, checkPlanMaterials, prepareShortageRequest, planDemand, storageNotice } from '../data/planning-store.js';
import { filterPlans, getRecipe, planAvailability, materialAvailability, formatPlanDate, formatPlanTime } from './plan-list.js';

initializeLayout('production-plans', 'Production Planning');
const find = selector => document.querySelector(selector);
const quantity = value => value == null ? 'Not checked' : new Intl.NumberFormat('en-PH', {maximumFractionDigits:3}).format(value);
const product = reference => getRecipe(reference)?.productName || reference;
const amount = (value,unit='pcs') => `${quantity(value)} ${unit}`;
let snapshot=getPlanningSnapshot();
let currentReference;
let opener;
let dirty=false;
const dialog=find('#plan-dialog');
const close=find('#close-plan');
const form=find('#plan-edit-form');
const salesDialog=find('#sales-demand-dialog');
const closeSales=find('#close-sales-demand');
const openSales=find('#open-sales-demand');
let returnToSalesDemand=false;

function message(selector,text,error=false){const element=find(selector);element.textContent=text;element.hidden=!text;element.classList.toggle('is-error',error);}
function badge(status){const element=document.createElement('span');element.className=`availability-badge ${status==='Available'||status==='Ready for production'?'available':status==='Shortage'||status==='On hold'?'shortage':'unchecked'}`;element.textContent=status;return element;}
function row(values){const element=document.createElement('tr');for(const value of values){const cell=document.createElement('td');if(typeof value==='object'&&value!==null)cell.append(value);else cell.textContent=value;element.append(cell);}return element;}
function summary(container,entries){container.replaceChildren();for(const [label,text]of entries){const group=document.createElement('div');const term=document.createElement('dt');const value=document.createElement('dd');term.textContent=label;value.textContent=text;group.append(term,value);container.append(group);}}
function button(text,label,handler){const action=document.createElement('button');action.type='button';action.className='plan-button view-plan';action.textContent=text;action.setAttribute('aria-label',label);action.addEventListener('click',()=>handler(action));return action;}
function populate(selector,region,empty,records){find(selector).replaceChildren(...records);find(region).hidden=records.length===0;find(empty).hidden=records.length>0;}
function currentPlan(){return snapshot.plans.find(plan=>plan.reference===currentReference);}

function renderDemand(){
  const unplanned=snapshot.demands.filter(demand=>!demand.planReferences.length&&demand.additionalRequired>0).length;
  find('#demand-count').textContent=`${unplanned} awaiting planning`;
  find('#incoming-rows').replaceChildren(...snapshot.demands.map(demand=>{
    const identity=document.createElement('div');const ref=document.createElement('strong');const customer=document.createElement('small');ref.textContent=demand.reference;customer.textContent=demand.customer;identity.append(ref,customer);
    let action='Covered by finished goods';
    if(demand.planReferences.length)action=button('View plan',`View plan for ${demand.reference}`,trigger=>openPlan(demand.planReferences[0],trigger));
    else if(demand.additionalRequired>0)action=button('Prepare plan',`Plan demand ${demand.reference}`,trigger=>{
      try{const reference=planDemand(demand.reference);snapshot=getPlanningSnapshot();renderList();renderDemand();openPlan(reference,find(`#incoming-rows button[data-demand="${demand.reference}"]`)||find('#plan-search'));message('#plan-feedback','Draft created and saved in this browser. Review targets and schedule.');}catch(error){message('#planning-feedback',error.message,true);}
    });
    if(typeof action==='object')action.dataset.demand=demand.reference;
    return row([identity,product(demand.recipeReference),amount(demand.quantity),amount(demand.sellable),amount(demand.allocated),amount(demand.planned),amount(demand.additionalRequired),formatPlanDate(demand.requiredDate),action]);
  }));
  find('#history-rows').replaceChildren(...snapshot.salesHistory.map(sale=>row([formatPlanDate(sale.date),product(sale.recipeReference),amount(sale.quantity,sale.unit)])));
}
function renderList(){
  const search=find('#plan-search'),date=find('#plan-date'),availability=find('#plan-availability'),status=find('#plan-status'),sort=find('#plan-sort');
  const matches=filterPlans(snapshot.plans,{query:search.value,date:date.value,availability:availability.value,status:status.value,sort:sort.value});
  const filtered=Boolean(search.value||date.value||availability.value||status.value);
  find('#plan-count').textContent=filtered?`${matches.length} of ${snapshot.plans.length} plans`:`${snapshot.plans.length} plans`;
  find('#clear-plan-filters').hidden=!filtered;find('#empty-clear-plan-filters').hidden=!filtered;
  find('#plan-rows').replaceChildren(...matches.map(plan=>{
    const action=button('View plan',`View plan ${plan.reference}`,trigger=>openPlan(plan.reference,trigger));action.dataset.plan=plan.reference;action.setAttribute('aria-haspopup','dialog');
    return row([plan.reference,formatPlanDate(plan.date),formatPlanTime(plan.startTime),plan.targets.length===1?product(plan.targets[0].recipeReference):`${plan.targets.length} products`,badge(plan.planningStatus),badge(planAvailability(plan)),badge(plan.readiness),action]);
  }));
  find('#plan-table-region').hidden=!matches.length;find('#plans-empty').hidden=!!matches.length;
  find('#plans-empty-title').textContent=snapshot.plans.length?'No plans found':'No production plans available';
  find('#plans-empty-message').textContent=snapshot.plans.length?'Try another search, date, status or material availability.':'There are no production plans to display.';
}
function renderTargetsAndMaterials(plan){
  populate('#target-rows','#target-region','#targets-empty',plan.targets.map(target=>{const recipe=getRecipe(target.recipeReference);return row([product(target.recipeReference),target.recipeReference,amount(target.quantity,target.unit),amount(recipe.yieldQuantity,recipe.yieldUnit),quantity(target.batches)]);}));
  populate('#material-rows','#material-region','#materials-empty',plan.materials.map(material=>row([material.name,quantity(material.required),quantity(material.available),material.unit,quantity(material.shortage),badge(materialAvailability(material))])));
}
function renderDetails(){
  const plan=currentPlan();dirty=false;
  find('#plan-detail-title').textContent=`Production plan ${plan.reference}`;
  summary(find('#plan-summary'),[['Plan reference',plan.reference],['Production date',formatPlanDate(plan.date)],['Scheduled start',formatPlanTime(plan.startTime)],['Planning status',plan.planningStatus],['Material availability',planAvailability(plan)],['Readiness',plan.readiness]]);
  const editable=plan.planningStatus==='Draft'&&!plan.executionLinked;
  form.hidden=!editable;
  const lockMessage=plan.executionLinked?'Execution batches are linked. Targets and schedule are locked.':plan.planningStatus==='Awaiting approval'?'Awaiting Admin approval. Targets and schedule are locked.':'';
  find('#plan-lock-message').textContent=lockMessage;find('#plan-lock-message').hidden=!lockMessage;
  find('#draft-date').value=plan.date;find('#draft-time').value=plan.startTime;
  find('#draft-targets').replaceChildren(...plan.targets.map(target=>{
    const group=document.createElement('div');group.className='plan-field';const label=document.createElement('label');const input=document.createElement('input');const recipe=getRecipe(target.recipeReference);
    input.type='number';input.id=`target-${target.recipeReference}`;input.dataset.recipe=target.recipeReference;input.min=recipe.yieldQuantity;input.step=recipe.yieldQuantity;input.max=recipe.yieldQuantity*1000;input.required=true;input.value=target.quantity;label.htmlFor=input.id;label.textContent=`${recipe.productName} target (${recipe.yieldUnit})`;group.append(label,input);return group;
  }));
  renderTargetsAndMaterials(plan);
  populate('#demand-rows','#demand-region','#demand-empty',plan.demands.map(demand=>row([demand.reference,product(demand.recipeReference),amount(demand.quantity),amount(demand.allocated),amount(demand.netRequired),formatPlanDate(demand.requiredDate)])));
  find('#check-materials').disabled=plan.executionLinked;
  find('#check-materials').title=plan.executionLinked?'The linked execution snapshot is locked.':'Compare recipe requirements with shared raw stock.';
  find('#prepare-request').hidden=planAvailability(plan)!=='Shortage'||!!plan.shortageRequest;
  const preview=find('#shortage-preview');preview.open=false;preview.hidden=planAvailability(plan)!=='Shortage';
  find('#shortage-rows').replaceChildren();find('#request-summary').replaceChildren();
  if(!preview.hidden){const request=plan.shortageRequest;const entries=[['Related plan',plan.reference],['Needed by',formatPlanDate(plan.date)],['Request status',request?.status||'No shortage request recorded']];if(request)entries.push(['Request reference',request.reference]);summary(find('#request-summary'),entries);find('#shortage-rows').append(...plan.materials.filter(material=>material.shortage>0).map(material=>row([material.name,quantity(material.required),quantity(material.available),quantity(material.shortage),material.unit])));}
}
function openPlan(reference,trigger){returnToSalesDemand=salesDialog.open;if(salesDialog.open)salesDialog.close();currentReference=reference;opener=trigger;message('#plan-feedback','');renderDetails();if(!dialog.open)dialog.showModal();dialog.scrollTop=0;close.focus();}
function draftValues(){return {date:find('#draft-date').value,startTime:find('#draft-time').value,targets:[...find('#draft-targets').querySelectorAll('input')].map(input=>({recipeReference:input.dataset.recipe,quantity:Number(input.value)}))};}
function refresh(){snapshot=getPlanningSnapshot();renderList();renderDemand();renderDetails();}
function perform(action,success){try{action();refresh();message('#plan-feedback',success);message('#planning-feedback',success);}catch(error){message('#plan-feedback',error.message,true);}}
form.addEventListener('input',()=>{dirty=true;message('#plan-feedback','Unsaved changes. Save the draft or check materials to apply them.');});
form.addEventListener('submit',event=>{event.preventDefault();perform(()=>savePlan(currentReference,draftValues()),'Draft saved in this browser.');});
find('#submit-plan').addEventListener('click',()=>perform(()=>{if(dirty)throw new Error('Save changes and check materials before submitting for approval.');if(planAvailability(getPlanningSnapshot().plans.find(plan=>plan.reference===currentReference))==='Not checked')throw new Error('Check materials before submitting for approval.');savePlan(currentReference,draftValues(),true);},'Plan saved for Admin approval in this browser. No approval has been granted.'));
find('#check-materials').addEventListener('click',()=>perform(()=>{if(dirty&&!form.hidden)savePlan(currentReference,draftValues());checkPlanMaterials(currentReference);},'Material requirements and shortages recalculated from the shared stock snapshot.'));
find('#prepare-request').addEventListener('click',()=>perform(()=>{if(dirty)throw new Error('Save changes and check materials before preparing a request.');prepareShortageRequest(currentReference);},'Shortage request saved locally for Admin review. Nothing was sent to Purchasing.'));
function clearFilters(){for(const selector of ['#plan-search','#plan-date','#plan-availability','#plan-status'])find(selector).value='';renderList();find('#plan-search').focus();}
for(const selector of ['#plan-date','#plan-availability','#plan-status','#plan-sort'])find(selector).addEventListener('change',renderList);
find('#plan-search').addEventListener('input',renderList);
find('#clear-plan-filters').addEventListener('click',clearFilters);find('#empty-clear-plan-filters').addEventListener('click',clearFilters);
openSales.addEventListener('click',()=>{renderDemand();salesDialog.showModal();closeSales.focus();});
closeSales.addEventListener('click',()=>salesDialog.close());
salesDialog.addEventListener('close',()=>{if(!dialog.open)openSales.focus();});
close.addEventListener('click',()=>dialog.close());
dialog.addEventListener('close',()=>{if(dirty)message('#planning-feedback','Unsaved changes were discarded.');dirty=false;if(returnToSalesDemand){returnToSalesDemand=false;salesDialog.showModal();const source=opener?.dataset.demand?find(`#incoming-rows button[data-demand="${opener.dataset.demand}"]`):null;(source||closeSales).focus();return;}if(opener?.isConnected)opener.focus();else{const replacement=opener?.dataset.demand?find(`#incoming-rows button[data-demand="${opener.dataset.demand}"]`):find(`#plan-rows button[data-plan="${currentReference}"]`);(replacement||find('#plan-search')).focus();}});
window.addEventListener('storage',event=>{if(event.key==='pan-de-gaianna.operations.planning.v1')location.reload();});
renderList();renderDemand();if(storageNotice)message('#planning-feedback',storageNotice,true);

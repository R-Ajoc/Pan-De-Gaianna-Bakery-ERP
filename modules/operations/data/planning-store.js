import { createPlanningSeed } from './planning-seed.js';
import { derivePlanning, validatePlanDraft, recipeFor, availabilityOf } from './planning-model.js';

const storageKey = 'pan-de-gaianna.operations.planning.v1';
let memory;
export let storageNotice = '';

function load() {
  if (memory) return memory;
  try {
    const raw = globalThis.localStorage?.getItem(storageKey);
    if (raw) {
      const value=JSON.parse(raw);
      if(value.version!==1 || !Array.isArray(value.plans)||!Array.isArray(value.demands)||!Array.isArray(value.rawMaterials)||!Array.isArray(value.finishedGoods)||!Array.isArray(value.salesHistory)) throw new Error('Invalid saved data');
      derivePlanning(value); // Validate references before accepting the local snapshot.
      memory=value;
    }
  } catch { storageNotice='Saved planning data could not be read. Sample records are shown.'; }
  if(!memory) memory=createPlanningSeed();
  return memory;
}
export function getPlanningSnapshot() { return derivePlanning(structuredClone(load())); }
function commit(next) {
  try {
    if(!globalThis.localStorage) throw new Error('Storage unavailable');
    globalThis.localStorage.setItem(storageKey,JSON.stringify(next));
  } catch { throw new Error('Browser storage is unavailable. Changes were not saved.'); }
  memory=next;
  return getPlanningSnapshot();
}
export function savePlan(reference,draft,submit=false) {
  const next=structuredClone(load());
  validatePlanDraft(next,reference,draft);
  const plan=next.plans.find(item=>item.reference===reference);
  const changed=JSON.stringify(plan.targets)!==JSON.stringify(draft.targets)||plan.date!==draft.date||plan.startTime!==draft.startTime;
  if(submit&&(changed||!plan.materialsChecked))throw new Error('Check materials before submitting for approval.');
  Object.assign(plan,{date:draft.date,startTime:draft.startTime,targets:draft.targets,planningStatus:submit?'Awaiting approval':'Draft'});
  if(changed){plan.materialsChecked=false;delete plan.shortageRequest;}
  return commit(next);
}
export function checkPlanMaterials(reference) {
  const next=structuredClone(load());const plan=next.plans.find(item=>item.reference===reference);
  if(!plan)throw new Error('Plan not found.');
  if(plan.executionLinked)throw new Error('Linked execution snapshots are locked.');
  plan.materialsChecked=true;
  return commit(next);
}
export function prepareShortageRequest(reference) {
  const next=structuredClone(load());const plan=next.plans.find(item=>item.reference===reference);
  const derived=derivePlanning(next).plans.find(item=>item.reference===reference);
  if(!plan||availabilityOf(derived)!=='Shortage')throw new Error('Check materials and identify a shortage first.');
  if(plan.shortageRequest)return getPlanningSnapshot();
  const number=Math.max(0,...next.plans.map(item=>Number(item.shortageRequest?.reference.split('-')[1])||0))+1;
  plan.shortageRequest={reference:`MSR-${String(number).padStart(3,'0')}`,status:'Awaiting Admin review'};
  return commit(next);
}
export function planDemand(reference) {
  const next=structuredClone(load());const snapshot=derivePlanning(next);const demand=snapshot.demands.find(item=>item.reference===reference);
  if(!demand)throw new Error('Demand not found.');
  if(demand.planReferences.length)return demand.planReferences[0];
  if(demand.netRequired===0)throw new Error('Finished goods already cover this demand.');
  const recipe=recipeFor(demand.recipeReference);
  const number=Math.max(0,...next.plans.map(plan=>Number(plan.reference.split('-')[1])||0))+1;
  const plan={reference:`PLN-${String(number).padStart(3,'0')}`,date:demand.requiredDate,startTime:'06:00',planningStatus:'Draft',executionLinked:false,materialsChecked:false,demandReferences:[reference],targets:[{recipeReference:demand.recipeReference,quantity:Math.ceil(demand.netRequired/recipe.yieldQuantity)*recipe.yieldQuantity}]};
  next.plans.push(plan);commit(next);return plan.reference;
}

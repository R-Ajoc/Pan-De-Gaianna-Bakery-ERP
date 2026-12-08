import './order-reference-migration.js';
import { currentActor } from './operations-context.js';

export const handoffStorageKey = 'pan-de-gaianna.operations.handoffs.v2';

export function readHandoffs() {
  const raw = globalThis.localStorage?.getItem(handoffStorageKey);
  if (!raw) return [];
  const records = JSON.parse(raw);
  if (!Array.isArray(records)) throw new Error('Saved submissions could not be read.');
  return records;
}

export function findHandoff(kind, source, payload) {
  return readHandoffs().find(item => item.kind === kind && item.source === source && JSON.stringify(item.payload) === JSON.stringify(payload));
}

// A local outbox demonstrates submission; it never records departmental receipt or changes stock.
// submittedBy defaults to the signed-in user; pass it when another role triggers the request
// (for example a Manager approval that sends a new-product request to Inventory).
export function submitHandoff(kind, source, destination, payload, { submittedBy } = {}) {
  return submitHandoffs([{kind,source,destination,payload,submittedBy}])[0];
}

// Persist related Inventory requests in one outbox write, avoiding a partially
// submitted batch if browser storage fails between report/transfer/return writes.
export function submitHandoffs(entries) {
  if(!Array.isArray(entries)||!entries.length)throw new Error('Prepared records are required.');
  const records=readHandoffs(),next=structuredClone(records),submittedAt=new Date().toISOString(),submittedBy=currentActor();
  const submitted=entries.map(({kind,source,destination,payload,submittedBy:sender})=>{
    if(!kind||!source||!destination||!payload)throw new Error('A prepared record is required.');
    const existing=next.find(item=>item.kind===kind&&item.source===source&&JSON.stringify(item.payload)===JSON.stringify(payload));
    if(existing)return existing;
    const number=Math.max(0,...next.map(item=>Number(item.reference.split('-')[1])||0))+1;
    const record={reference:`SUB-${String(number).padStart(3,'0')}`,kind,source,destination,payload:structuredClone(payload),submittedAt,submittedBy:sender||submittedBy,status:'Submitted (mock)'};
    next.push(record);return record;
  });
  if(next.length!==records.length) {
    if(!globalThis.localStorage)throw new Error('Browser storage is unavailable. Submission was not saved.');
    globalThis.localStorage.setItem(handoffStorageKey,JSON.stringify(next));
  }
  return submitted;
}
